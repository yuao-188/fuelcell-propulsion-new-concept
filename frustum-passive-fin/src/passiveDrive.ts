import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { finSlideSlope } from './plate';
import type { StackStage } from './stacks';

const shaftDepth = 1.41;
const tau = 2 * Math.PI;

// A flattened helix fits the free space on the back of the plate. The
// morph changes the pitch while preserving the section of the spring wire.
function coil(closedLength:number, openLength:number, turns:number, direction:number) {
  const rings = Math.ceil(turns * 24), sides = 8;
  const closed:number[] = [], open:number[] = [], indices:number[] = [];
  for (let row=0; row<=rings; row++) {
    const t=row/rings, theta=t*tau*turns;
    for (let j=0; j<sides; j++) {
      const a=tau*j/sides;
      const x=(6.05+.43*Math.cos(a))*Math.cos(theta);
      const z=shaftDepth+(.43+.14*Math.cos(a))*Math.sin(theta);
      const wireLift=.60*Math.sin(a);
      closed.push(x,direction*(t*closedLength+wireLift),z);
      open.push(x,direction*(t*openLength+wireLift),z);
    }
  }
  function triangle(a:number,b:number,c:number) {
    if(direction===1) indices.push(a,b,c);
    else indices.push(a,c,b);
  }
  for (let i=0; i<rings; i++) for (let j=0; j<sides; j++) {
    const a=i*sides+j, b=i*sides+(j+1)%sides;
    triangle(a,b,a+sides);
    triangle(b,b+sides,a+sides);
  }
  for(let j=1;j<sides-1;j++) {
    triangle(0,j+1,j);
    triangle(rings*sides,rings*sides+j,rings*sides+j+1);
  }
  function shape(points:number[]) {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
    g.setIndex(indices); g.computeVertexNormals();
    return g;
  }
  const g=shape(closed), expanded=shape(open);
  g.morphAttributes.position=[expanded.getAttribute('position')];
  g.morphAttributes.normal=[expanded.getAttribute('normal')];
  g.computeBoundingSphere();
  return g;
}

function material(name:string, color:string, metalness:number, roughness:number, finish:string) {
  const surface = new THREE.MeshStandardMaterial({color,metalness,roughness});
  surface.name=name;
  surface.userData.finish=finish;
  return surface;
}

export function createPassiveDrive(s:StackStage) {
  const group=new THREE.Group(), carrier=new THREE.Group();
  group.name='感温弹簧与回位机构';
  carrier.name='与翅片同步的滑块';
  const height=s.outerFront-s.innerFront;
  const bottom=10, top=height-5, rest=bottom+19;
  const x=s.finFront-s.front+12;
  const inner=THREE.MathUtils.lerp(s.innerFront,s.innerRear,x/s.length);
  const mid=(s.outerFront+s.innerFront+s.outerRear+s.innerRear)/4;
  const slope=finSlideSlope(s);
  // All components, including the pin fastened to the blade, move in the
  // same inclined plane as the external guide rails.
  group.matrix.set(1,0,0,x-s.length/2, 0,1,0,inner-mid, 0,slope,1,inner*slope, 0,0,0,1);
  group.matrixAutoUpdate=false;
  group.add(carrier);

  const steel=material('弹簧座和导杆','#879ba8',.68,.28,'guide');
  const slideMetal=material('传力滑块','#57777c',.61,.32,'drive-crosshead');
  const fastener=material('定位销','#46525a',.52,.35,'brushed-metal');
  const active=material('感温弹簧','#da9c4f',.64,.32,'sma-spring');
  const bias=material('回位弹簧','#a7c7d5',.68,.26,'return-spring');

  function bar(x:number,y:number,z:number,w:number,h:number,d:number) {
    return new THREE.BoxGeometry(w,h,d).translate(x,y,z);
  }
  // Local X/Z is the cross-section of the rod. Bores continue through
  // both fixed saddles and the moving shuttle.
  function collar(y:number,width:number,depth:number,h:number) {
    const outline=new THREE.Shape(), bore=new THREE.Path();
    outline.absellipse(0,0,width,depth,0,tau,false,0);
    bore.absellipse(0,0,1.35,.24,0,tau,true,0);
    outline.holes.push(bore);
    return new THREE.ExtrudeGeometry(outline,{depth:h,bevelEnabled:false,curveSegments:24})
      .rotateX(-Math.PI/2).translate(0,y-h/2,shaftDepth);
  }
  function pin(x:number,y:number,z:number) {
    return new THREE.CylinderGeometry(1.08,1.14,.19,8).rotateX(Math.PI/2).translate(x,y,z);
  }
  function joined(owner:THREE.Group, name:string, pieces:THREE.BufferGeometry[], mat:THREE.Material) {
    const flat=pieces.map(g=>g.index?g.toNonIndexed():g);
    const mesh=new THREE.Mesh(mergeGeometries(flat),mat);
    mesh.name=name; owner.add(mesh);
    for(const g of new Set([...flat,...pieces])) g.dispose();
  }
  const rod=new THREE.CylinderGeometry(1,1,top-bottom+3,16).scale(1.03,1,.18)
    .translate(0,(top+bottom)/2,shaftDepth);
  const fixed:THREE.BufferGeometry[]=[rod], screwHeads:THREE.BufferGeometry[]=[];
  for(const y of [bottom,top]) {
    // Each cantilever is fastened to the top of the stationary left guide lip.
    // The portion over the blade clears it even at the end positions.
    const end=y===bottom?-1:1;
    const rodHead=new THREE.CylinderGeometry(1.7,1.7,.30,16).scale(1,1,.21)
      .translate(0,y+end*1.35,shaftDepth);
    fixed.push(collar(y,7.2,.66,2.4), rodHead, bar(-8.1,y,1.54,13.2,2.4,.40),
      bar(-13.0,y,1.26,2.2,5.4,.44));
    for(const dy of [-1.65,1.65]) screwHeads.push(pin(-13,y+dy,1.58));
  }
  joined(group,'弹簧固定支座与导向杆',fixed,steel);
  joined(group,'支座紧固件',screwHeads,fastener);
  joined(carrier,'滑块及翅片连接耳',[
    collar(0,7.3,.67,4),
    bar(9.0,0,1.48,11.8,3.8,.54),
    bar(15.8,0,1.125,6.4,5.6,.89),
  ],slideMetal);
  joined(carrier,'翅片连接销',[pin(15.8,0,1.66)],fastener);

  // The inner spring pushes the shuttle outwards when heated. The
  // opposing return spring stays captured between the shuttle and outer saddle.
  const endWire=.60;
  const innerSeat=bottom+1.2+endWire, outerSeat=top-1.2-endWire;
  const pushLength=rest-2-endWire-innerSeat, returnLength=outerSeat-rest-2-endWire;
  const push=new THREE.Mesh(coil(pushLength,pushLength+s.finTravel,6,1),active);
  const pull=new THREE.Mesh(coil(returnLength,returnLength-s.finTravel,5,-1),bias);
  push.name='感温推簧'; pull.name='外侧回位压簧';
  push.position.y=innerSeat; pull.position.y=outerSeat;
  group.add(push,pull);
  function setTravel(fraction:number) {
    const t=THREE.MathUtils.clamp(fraction,0,1);
    carrier.position.y=rest+t*s.finTravel;
    push.morphTargetInfluences![0]=t;
    pull.morphTargetInfluences![0]=t;
  }
  setTravel(0);
  return {group,setTravel};
}
