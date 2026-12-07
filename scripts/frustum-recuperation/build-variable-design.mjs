import {mkdir,writeFile,rename,copyFile,unlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {Document,NodeIO} from '@gltf-transform/core';
import {Color} from 'three';
import {createKernel} from './model-kernel.mjs';
import {buildDetailedMachinery} from './detailed-machinery.mjs';
import {buildStraightShells} from './straight-shells.mjs';
import {buildFrustumStacks} from './frustum-stacks.mjs';
import {buildCompactFluidNetworks} from './compact-fluid-networks.mjs';
import {buildSupportFrame} from './support-frame.mjs';
import {buildFrontInstallation} from './front-installation.mjs';
import {buildMotorHeatRecovery} from './motor-heat-recovery.mjs';
import {buildStage0Recuperator} from './stage0-31f-recuperator.mjs';
import {getIntakeGeometry} from '../../frustum-recuperation/intake-kinematics.mjs';

const root=resolve(import.meta.dirname,'../..'),ctx=await createKernel();
const {M,P,parts,add}=ctx,stackCount=P.stacks.length;
console.log('Building motor heat recovery, A2 31F recuperator, and pressure circuits...');
const heatRecovery=buildMotorHeatRecovery(ctx);
const recuperator=buildStage0Recuperator(ctx);
const fluids=buildCompactFluidNetworks(ctx,heatRecovery);
console.log('Building support frame and annular frustum stacks...');
const support=buildSupportFrame(ctx);
const stacks=buildFrustumStacks(ctx,fluids);
console.log('Building retained fan, compressor, and upgraded interstage mixer shells...');
const frontInstallation=buildFrontInstallation(ctx);
const machinery=buildDetailedMachinery(ctx,heatRecovery,frontInstallation);
const shells=buildStraightShells(ctx,fluids.linerCutters,recuperator.guideSeats);

// High-altitude default opening = 0.28 for Scheme A2 (can articulate 0..100% in UI)
const pose={opening:0.28,pitchDeg:0,yawDeg:0};
for(const stage of P.variableIntake.stages)for(const g of getIntakeGeometry(P,stage,pose)){
  const raw=M.ofMesh({numProp:3,vertProperties:new Float32Array(g.positions),triVerts:new Uint32Array(g.indices)});
  const isStage3Duct=stage===P.hydrogen.sideSupply.mountStage+1&&g.role==='duct';
  const isStage2Duct=stage===2&&g.role==='duct';
  const fixedGeometry=isStage3Duct||isStage2Duct;
  let solid=raw;
  if(isStage3Duct){solid=raw.subtract(heatRecovery.ductSeat);raw.delete();}
  if(isStage2Duct){solid=raw.subtract(recuperator.ductSeats);raw.delete();}
  add(g.id,g.name??g.id,'variableIntake',g.color??'#a4b3bf',solid,
    {clip:true,stage,variableStage:stage,motionRole:g.role,finish:g.role,fixedGeometry,
      metallic:g.metallic??.85,roughness:g.roughness??.3});
}

const report={schema:1,revision:'20261207-40kw-a2-31f-recuperation',units:'mm',
  dimensionSource:'40 kW / 6000 m (-24C) / PR 2.44 closed-cathode frustum engine with Scheme A2 31F serpentine recuperator',
  scope:'illustrative hollow frustum stacks with A2 Stage-0 31F serpentine coil recuperator, cathode conditioner, dual-mode valves, and interstage lobed mixers',
  length:P.layoutRear,schematicStacks:stackCount,stackForwardShift:P.stackForwardShift,
  moduleCounts:P.stacks.map(s=>s.modules),portCounts:Object.fromEntries(['air','hydrogen','return','cathode'].map(k=>[k,fluids.ports.filter(p=>p.fluid===k).length])),
  ports:fluids.ports,stacks,machinery,shells,plumbing:fluids.checks,supportFrame:support.report,
  frontInstallation:frontInstallation.verification,
  motorHeatRecovery:heatRecovery.check,
  stage0Recuperation:recuperator.verification,
  variableIntakes:{stages:P.variableIntake.stages,petalsPerStage:24,pose,deflectionRangeDeg:[-5,5],
    articulation:'independent aperture and two-axis deflection; shared browser/validation solver'},
  parts:parts.length,broadPhasePairs:0,exactPairs:0,collisions:[],fluidChecks:{},errors:[]};

assert.equal(stacks.length,4);assert.equal(shells.length,380);
assert.deepEqual(stacks.map(s=>s.front),[700,1100,1450,1770]);

const box=parts.map(p=>p.solid.boundingBox());
const overlap=(a,b)=>[0,1,2].every(k=>a.max[k]>b.min[k]+1e-5&&b.max[k]>a.min[k]+1e-5);
console.log('Checking exact material intersections across all parts...',parts.length);
for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++){
  report.broadPhasePairs++;
  if(!overlap(box[i],box[j]))continue;
  report.exactPairs++;
  const common=parts[i].solid.intersect(parts[j].solid),volume=common.volume();common.delete();
  if(volume>.001)report.collisions.push({a:parts[i].id,b:parts[j].id,volume});
}
console.log('Collision pairs:',report.collisions.length);

const circuits={
  cathodeCircuit:fluids.bores.cathodeCircuit,
  anodeCircuit:fluids.bores.anodeCircuit,
  motorCoolant:heatRecovery.coolantBore,
};
for(const [name,bore] of Object.entries(circuits)){
  const components=bore.decompose();report.fluidChecks[name]={connectedComponents:components.length,obstructions:[]};
  const expected=name==='cathodeCircuit'?2:1;
  report.fluidChecks[name].expectedComponents=expected;
  if(components.length!==expected)report.errors.push(`${name}: expected ${expected} separate networks, got ${components.length}`);
  components.forEach(s=>s.delete());const bb=bore.boundingBox();
  for(let i=0;i<parts.length;i++)if(overlap(box[i],bb)){
    const blocked=parts[i].solid.intersect(bore),volume=blocked.volume();blocked.delete();
    if(volume>.001)report.fluidChecks[name].obstructions.push({part:parts[i].id,volume});
  }
  if(report.fluidChecks[name].obstructions.length)report.errors.push(`${name}: obstruction`);
}

await mkdir(resolve(root,'frustum-recuperation/public'),{recursive:true});
await writeFile(resolve(root,'frustum-recuperation/verification.json'),JSON.stringify(report,null,2));
if(report.collisions.length||report.errors.length){
  console.error(JSON.stringify({collisions:report.collisions,errors:report.errors,fluidChecks:report.fluidChecks},null,2));
  throw new Error('Assembly failed; new geometry was not exported.');
}
console.log('Exporting validated geometry...');
for(const part of fluids.inspectionParts??[]){
  const {id,name,group,color,solid,...extra}=part;
  add(id,name,group,color,solid,extra);
}
const doc=new Document(),buffer=doc.createBuffer(),scene=doc.createScene('Hydrogen engine frustum A2 recuperation variant');
scene.setExtras({revision:report.revision,length:report.length,schematicStacks:stackCount,countIsIllustrative:true});
const materials=new Map();
for(const part of parts){
  const norm=part.solid.calculateNormals(0,35),data=norm.getMesh();
  const positions=new Float32Array(data.numVert*3),normals=new Float32Array(data.numVert*3);
  for(let k=0;k<data.numVert;k++)for(let a=0;a<3;a++){positions[k*3+a]=data.vertProperties[k*data.numProp+a];normals[k*3+a]=data.vertProperties[k*data.numProp+a+3];}
  const indices=new Uint32Array(data.triVerts);norm.delete();
  const metal=part.metallic??.62,rough=part.roughness??.34,key=`${part.color}/${metal}/${rough}`;
  if(!materials.has(key)){const c=new Color(part.color);materials.set(key,doc.createMaterial(key).setBaseColorFactor([c.r,c.g,c.b,1]).setMetallicFactor(metal).setRoughnessFactor(rough).setDoubleSided(true));}
  const primitive=doc.createPrimitive()
    .setAttribute('POSITION',doc.createAccessor().setType('VEC3').setArray(positions).setBuffer(buffer))
    .setAttribute('NORMAL',doc.createAccessor().setType('VEC3').setArray(normals).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(indices).setBuffer(buffer)).setMaterial(materials.get(key));
  const {solid,color,name,metallic,roughness,...extras}=part;
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(primitive)).setExtras(extras));
}
const temporaryModel=resolve(root,'../frustum-recuperation.building.glb');
await new NodeIO().write(temporaryModel,doc);
const modelTarget=resolve(root,'frustum-recuperation/public/model.glb');
try { await rename(temporaryModel,modelTarget); }
catch(error) {
  if(!['EPERM','EACCES'].includes(error.code))throw error;
  await copyFile(temporaryModel,modelTarget);await unlink(temporaryModel);
}
console.log(JSON.stringify({parts:parts.length,schematicStacks:stackCount,exactPairs:report.exactPairs,collisions:0},null,2));
