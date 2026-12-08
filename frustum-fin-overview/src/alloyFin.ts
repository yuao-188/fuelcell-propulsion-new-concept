import * as THREE from 'three';
import { createPlateMaterials, finSlideSlope, makePlateParts } from './plate';
import { STAGES, radiusAt } from './stacks';

const panelCount = 8;
const panelLength = 5.4;
const bendLength = 1.5;
const sheetThickness = .38;
const stepsPerPanel = 20;

// Build both skins and the rolled edges of one continuous pleated strip.
// The centreline is integrated in material coordinates: every panel keeps
// its developed length, including while its neighbours are turning.
function foldedSheet(width: number, material: THREE.MeshStandardMaterial) {
  const steps = panelCount * stepsPerPanel;
  const step = panelLength / stepsPerPanel;
  const geometry = new THREE.BufferGeometry();
  const points = new THREE.Float32BufferAttribute((steps + 1) * 8 * 3, 3);
  points.setUsage(THREE.DynamicDrawUsage);
  const colors: number[] = [], indices: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const withinPanel = i % stepsPerPanel;
    const crease = i > 0 && i < steps && Math.min(withinPanel, stepsPerPanel-withinPanel)*step < .46;
    for (let k=0; k<8; k++) {
      const tone = crease ? .79 : k<2 ? 1 : .9;
      colors.push(tone,tone,tone);
    }
    if (i === steps) continue;
    for (let k=0; k<8; k+=2) {
      const a=i*8+k;
      indices.push(a,a+1,a+9, a,a+9,a+8);
    }
  }
  const tip=steps*8;
  indices.push(tip,tip+1,tip+4, tip,tip+4,tip+5);
  geometry.setIndex(indices);
  geometry.setAttribute('position',points);
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const mesh=new THREE.Mesh(geometry,material);
  mesh.name='沿交替折线展开的记忆合金薄片';
  const rad = THREE.MathUtils.degToRad;
  function setFold(t: number) {
    const openness=THREE.MathUtils.clamp(t,0,1);
    const mean=rad(3 + 84*(1-openness)**1.65);
    const amplitude=rad(1.8 + 80.2*(1-openness));
    const heading=(distance:number) => {
      const panel=Math.min(panelCount-1,Math.floor(distance/panelLength));
      const sign=panel%2===0?-1:1;
      const local=distance-panel*panelLength;
      let swing=sign;
      if(panel>0 && local<bendLength/2) swing=sign*2*local/bendLength;
      if(panel<panelCount-1 && panelLength-local<bendLength/2) swing=sign*2*(panelLength-local)/bendLength;
      const rootBlend=Math.min(1,distance/.8);
      return (mean+amplitude*swing)*rootBlend;
    };
    let y=0, z=sheetThickness/2;
    for(let i=0;i<=steps;i++) {
      const s=i*step, a=heading(s);
      const dy=-Math.sin(a)*sheetThickness/2, dz=Math.cos(a)*sheetThickness/2;
      const halfWidth=width/2-Math.max(0,1.4-(steps-i)*step);
      const offset=i*8;
      points.setXYZ(offset,   -halfWidth,y+dy,z+dz);
      points.setXYZ(offset+1,  halfWidth,y+dy,z+dz);
      points.setXYZ(offset+2,  halfWidth,y+dy,z+dz);
      points.setXYZ(offset+3,  halfWidth,y-dy,z-dz);
      points.setXYZ(offset+4,  halfWidth,y-dy,z-dz);
      points.setXYZ(offset+5, -halfWidth,y-dy,z-dz);
      points.setXYZ(offset+6, -halfWidth,y-dy,z-dz);
      points.setXYZ(offset+7, -halfWidth,y+dy,z+dz);
      const stepAngle=heading(s+step/2);
      y+=step*Math.cos(stepAngle);
      z+=step*Math.sin(stepAngle);
    }
    points.needsUpdate=true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }
  setFold(0);
  return {mesh,setFold};
}

export function createAlloyCell() {
  const stage=STAGES[0], group=new THREE.Group(), plateMaterials=createPlateMaterials();
  group.name='单片与固定根部的记忆合金翅片';
  for(const part of makePlateParts(stage,'cut',false)) {
    const mesh=new THREE.Mesh(part.geometry,plateMaterials[part.material]);
    mesh.name=part.label;
    group.add(mesh);
  }
  for(const key of ['fin','guide','retainer'] as const) plateMaterials[key].dispose();

  const base=new THREE.Group();
  const centerX=(stage.finRear+stage.finFront)/2;
  const radius=radiusAt(stage,centerX);
  const centerR=(stage.outerFront+stage.innerFront+stage.outerRear+stage.innerRear)/4;
  const taper=(stage.outerRear-stage.outerFront)/stage.length;
  const slope=finSlideSlope(stage);
  // Local Y is radial, local Z points away from the back of the bipolar plate.
  // This single fixed frame attaches the entire width of the root to the taper.
  base.matrix.set(1,0,0,centerX-(stage.front+stage.rear)/2,
    taper,1,0,radius-centerR, taper*slope,slope,1,radius*slope, 0,0,0,1);
  base.matrixAutoUpdate=false;
  group.add(base);
  const width=stage.finRear-stage.finFront;
  const surface=new THREE.MeshStandardMaterial({color:'#9bb4c2',metalness:.62,roughness:.34});
  surface.userData.keepColor=true;
  const outline=new THREE.Shape(), w=width/2;
  outline.moveTo(-w,0);outline.lineTo(-w,-22);outline.lineTo(-w+2,-24);
  outline.lineTo(w-2,-24);outline.lineTo(w,-22);outline.lineTo(w,0);outline.closePath();
  const root=new THREE.Mesh(new THREE.ExtrudeGeometry(outline,{
    depth:sheetThickness,bevelEnabled:false
  }),surface);
  root.name='贴合极板外侧的固定根部';
  base.add(root);
  const face=surface.clone();
  face.vertexColors=true;
  const sheet=foldedSheet(width,face);
  base.add(sheet.mesh);
  return {group,setFold:sheet.setFold};
}
