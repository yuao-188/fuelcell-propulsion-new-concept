import * as THREE from 'three';
import { createPlateMaterials, finSlideSlope, makePlateParts } from './plate';
import { STAGES, angleForCell, radiusAt } from './stacks';

const foilThickness = .42;
const freeLength = 40;
const bendLength = 5.4;
const foilRows = [0, ...Array.from({length:20}, (_,i)=>(i+1)*bendLength/20),
  freeLength-2.3, freeLength-1.1, freeLength];

// Each plate carries one broad leaf. Only the rounded shoulder changes its
// curvature; the entire free face turns with the shoulder as a single blade.
function createLeaf(width:number) {
  const geometry = new THREE.BufferGeometry();
  const surface = new THREE.Float32BufferAttribute(foilRows.length*8*3,3);
  surface.setUsage(THREE.DynamicDrawUsage);
  const indices:number[] = [], shades:number[] = [];
  for(let i=0;i<foilRows.length;i++) {
    for(let j=0;j<8;j++) {
      const tone = j<2 ? 1 : j===4||j===5 ? .90 : .69;
      shades.push(tone,tone,tone);
    }
    if(i===foilRows.length-1) continue;
    for(let j=0;j<8;j+=2) {
      const a=i*8+j;
      indices.push(a,a+1,a+9,a,a+9,a+8);
    }
  }
  const tip=(foilRows.length-1)*8;
  indices.push(tip,tip+1,tip+4,tip,tip+4,tip+5);
  geometry.setIndex(indices);
  geometry.setAttribute('position',surface);
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(shades,3));

  function setFold(value:number) {
    // Local Y is radial and −Z is the circumferential folding direction.
    // In the warm state the small outward pitch leaves room for the next
    // leaf beneath this one after they overlap around the circular rim.
    const heading=THREE.MathUtils.degToRad(THREE.MathUtils.lerp(-85,0,THREE.MathUtils.clamp(value,0,1)));
    const curvature=heading/bendLength;
    for(let i=0;i<foilRows.length;i++) {
      const s=foilRows[i], shoulder=Math.min(bendLength,s), angle=curvature*shoulder;
      const sin=Math.sin(angle), cos=Math.cos(angle);
      const bendY=Math.abs(curvature)<1e-7 ? shoulder : sin/curvature;
      const bendZ=Math.abs(curvature)<1e-7 ? 0 : 2*Math.sin(angle/2)**2/curvature;
      const y=bendY+(s-shoulder)*cos, z=foilThickness/2+bendZ+(s-shoulder)*sin;
      const dy=-sin*foilThickness/2, dz=cos*foilThickness/2;
      const w=width/2-Math.max(0,s-(freeLength-2.3));
      const a=i*8;
      surface.setXYZ(a,   -w,y+dy,z+dz);
      surface.setXYZ(a+1,  w,y+dy,z+dz);
      surface.setXYZ(a+2,  w,y+dy,z+dz);
      surface.setXYZ(a+3,  w,y-dy,z-dz);
      surface.setXYZ(a+4,  w,y-dy,z-dz);
      surface.setXYZ(a+5, -w,y-dy,z-dz);
      surface.setXYZ(a+6, -w,y-dy,z-dz);
      surface.setXYZ(a+7, -w,y+dy,z+dz);
    }
    surface.needsUpdate=true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }
  setFold(0);
  return {geometry,setFold};
}

function createModel(wholeStack:boolean) {
  const stage=STAGES[0], group=new THREE.Group(), plateMaterials=createPlateMaterials();
  group.name=wholeStack?'一级整堆与周向搭叠翅片':'单片与周向翻转的记忆合金翅片';
  const centerR=(stage.outerFront+stage.innerFront+stage.outerRear+stage.innerRear)/4;
  const cellFrame=new THREE.Matrix4().makeTranslation(0,centerR,0);
  const add=(name:string,geometry:THREE.BufferGeometry,material:THREE.Material,
    local=new THREE.Matrix4())=>{
    if(wholeStack) {
      const mesh=new THREE.InstancedMesh(geometry,material,stage.count);
      mesh.name=name;
      for(let index=0;index<stage.count;index++) {
        const frame=new THREE.Matrix4().makeRotationX(angleForCell(stage,index));
        mesh.setMatrixAt(index,frame.multiply(cellFrame).multiply(local));
      }
      mesh.frustumCulled=false;
      group.add(mesh);
    } else {
      const mesh=new THREE.Mesh(geometry,material);
      mesh.name=name;
      mesh.matrix.copy(local);
      mesh.matrixAutoUpdate=false;
      group.add(mesh);
    }
  };
  const parts=makePlateParts(stage,wholeStack?'exterior':'cut',false);
  const used=new Set(parts.map(p=>p.material));
  for(const part of parts) add(part.label,part.geometry,plateMaterials[part.material]);
  for(const [key,material] of Object.entries(plateMaterials)) {
    if(!used.has(key as keyof typeof plateMaterials)) material.dispose();
  }

  const width=stage.finRear-stage.finFront, w=width/2;
  const x=(stage.finRear+stage.finFront)/2, r=radiusAt(stage,x);
  const taper=(stage.outerRear-stage.outerFront)/stage.length, slope=finSlideSlope(stage);
  // The root is flush with the outside face of the same tapered bipolar
  // plate across the full blade width. Sheet and root share this exact frame.
  const frame=new THREE.Matrix4().set(1,0,0,x-(stage.front+stage.rear)/2,
    taper,1,0,r-centerR, taper*slope,slope,1,r*slope, 0,0,0,1);
  const anchor=new THREE.MeshStandardMaterial({color:'#778d99',metalness:.65,roughness:.36});
  anchor.userData.keepColor=true;
  const outline=new THREE.Shape();
  outline.moveTo(-w,0);outline.lineTo(-w,-20);outline.lineTo(-w+2,-22);
  outline.lineTo(w-2,-22);outline.lineTo(w,-20);outline.lineTo(w,0);outline.closePath();
  add('贴合极板外侧的固定片根',new THREE.ExtrudeGeometry(outline,{
    depth:foilThickness,bevelEnabled:false
  }),anchor,frame);
  const face=new THREE.MeshStandardMaterial({color:'#a8bbc4',metalness:.68,roughness:.36,vertexColors:true});
  face.userData.keepColor=true;
  const leaf=createLeaf(width);
  add('周向折伏的整片记忆合金翅片',leaf.geometry,face,frame);
  return {group,setFold:leaf.setFold};
}

export function createAlloyCell() {return createModel(false);}
export function createAlloyStack() {return createModel(true);}
