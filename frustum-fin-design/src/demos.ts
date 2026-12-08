import * as THREE from 'three';
import { STAGES, radiusAt, hoodFront, inletHoodRadius, collectorRadius } from './stacks';
import { coneFinHeightAt, coneRadiusAt } from './front';
import { createPlateMaterials, finSlideSlope, makePlateParts, plateAnchors } from './plate';

const V = THREE.Vector3;
const clamp01 = (v: number) => THREE.MathUtils.clamp(v, 0, 1);
const mix = THREE.MathUtils.lerp;

export function createCell() {
  const stage = STAGES[0];
  const materials = createPlateMaterials();
  const group = new THREE.Group();
  const slider = new THREE.Group();
  group.name = '一级单电池局部剖面';
  slider.name = '径向滑动部件';
  group.add(slider);
  for (const part of makePlateParts(stage, 'cut')) {
    const mesh = new THREE.Mesh(part.geometry, materials[part.material]);
    mesh.name = part.label;
    (part.moving ? slider : group).add(mesh);
  }

  const anchors = plateAnchors(stage);
  const tracking = anchors.filter(anchor => anchor.moving).map(anchor => ({
    point: anchor.point, closedY: anchor.point.y, closedZ: anchor.point.z
  }));
  function setTravel(t: number) {
    const stroke = stage.finTravel * clamp01(t);
    slider.position.set(0, stroke, stroke * finSlideSlope(stage));
    for (const anchor of tracking) {
      anchor.point.y = anchor.closedY + slider.position.y;
      anchor.point.z = anchor.closedZ + slider.position.z;
    }
  }
  return { group, anchors, setTravel };
}

const cool = new THREE.Color('#2083B8');
const warm = new THREE.Color('#E88A38');
const exhaust = new THREE.Color('#8F67AB');
type Radius = (x:number) => number;

// x is monotone; the radius is evaluated from the adjacent physical parts,
// avoiding splines overshooting a sleeve or the collecting cone.
class StreamPath extends THREE.Curve<THREE.Vector3> {
  constructor(readonly start:number, readonly end:number, readonly radius:Radius,
    readonly angle:number | ((x:number) => number)) {
    super();
  }
  getPoint(t:number,target = new V()) {
    const x = mix(this.start,this.end,t), r = this.radius(x);
    const a = typeof this.angle === 'number' ? this.angle : this.angle(x);
    return target.set(x,r*Math.cos(a),r*Math.sin(a));
  }
}

type StreamDefinition = {
  curve:StreamPath;
  heating?:[number,number];
  phase:number;
  arrowCount:number;
  thin?:boolean;
};

function streamlines(definitions: StreamDefinition[], fixedHeat = false) {
  const group = new THREE.Group();
  const segments = 100, sides = 6;
  const direction = new V(), position = new V(), circumferential = new V(), radial = new V();
  const frame = new THREE.Matrix4(), color = new THREE.Color();
  const arrowGeometry = new THREE.ConeGeometry(3.6,10.2,8);
  const streams = definitions.map(def => {
    const tube = new THREE.TubeGeometry(def.curve,segments,def.thin ? .64 : .94,sides,false);
    const colorArray = new THREE.Float32BufferAttribute(new Float32Array(tube.attributes.position.count*3),3);
    tube.setAttribute('color',colorArray);
    // TubeGeometry maps distance along the curve; use its actual world-space x
    // when colouring the warmed section.
    const baseMaterial = new THREE.MeshBasicMaterial({vertexColors:true, toneMapped:false});
    const tubeMesh = new THREE.Mesh(tube,baseMaterial);
    group.add(tubeMesh);
    const arrows = Array.from({length:def.arrowCount},()=>{
      const mesh = new THREE.Mesh(arrowGeometry,new THREE.MeshBasicMaterial({toneMapped:false}));
      const size = def.thin ? .82 : 1;
      // Flat arrowheads fit the tangential width of an actual inter-plate gap.
      mesh.scale.set(.14*size,size,size);
      group.add(mesh);
      return mesh;
    });
    return {def,colorArray,arrows};
  });
  function colorAt(def:StreamDefinition,x:number,travel:number) {
    if (!def.heating) return color.copy(exhaust);
    const [a,b]=def.heating;
    const blend=THREE.MathUtils.smoothstep(x,a,b)*(fixedHeat ? 1 : travel);
    return color.copy(cool).lerp(warm,blend);
  }
  let previous = -1;
  function update(elapsedSeconds:number, travel:number) {
    const t = clamp01(travel);
    for (const {def,colorArray,arrows} of streams) {
      if (Math.abs(previous-t)>.00001) {
        for (let i=0;i<=segments;i++) {
          const c=colorAt(def,def.curve.getPointAt(i/segments,position).x,t);
          for (let j=0;j<=sides;j++) colorArray.setXYZ(i*(sides+1)+j,c.r,c.g,c.b);
        }
        colorArray.needsUpdate=true;
      }
      const length = def.curve.getLength();
      arrows.forEach((arrow,i)=>{
        const u=(elapsedSeconds*64/length+def.phase+i/arrows.length)%1;
        def.curve.getPointAt(u,arrow.position);
        def.curve.getTangentAt(u,direction);
        direction.normalize();
        circumferential.set(0,-arrow.position.z,arrow.position.y).normalize();
        radial.crossVectors(circumferential,direction).normalize();
        circumferential.crossVectors(direction,radial).normalize();
        arrow.quaternion.setFromRotationMatrix(frame.makeBasis(circumferential,direction,radial));
        arrow.material.color.copy(colorAt(def,arrow.position.x,t));
        // Keeping the tips on the drawn path avoids jarring jumps at either end.
        arrow.visible = u>.014 && u<.986;
      });
    }
    previous = t;
  }
  update(0,1);
  return {group,update};
}

export function createFlow() {
  const [s1,s2] = STAGES;
  const lip = hoodFront(s1);
  const external = (fraction:number):Radius => x => {
    if(x<lip) {
      const r0=radiusAt(s1,lip,'outer');
      const rLip=mix(r0,inletHoodRadius(s1,lip),fraction);
      return rLip+.10*(lip-x);
    }
    if(x<=s1.rear) return mix(radiusAt(s1,x,'outer'),inletHoodRadius(s1,x),fraction);
    if(x<s2.front) return mix(collectorRadius(s1,x),inletHoodRadius(s1,x),fraction);
    return mix(radiusAt(s2,x,'inner'),radiusAt(s2,x,'outer'),fraction);
  };
  const spent = (x:number) => {
    if(x<=s1.rear) return mix(radiusAt(s1,x,'inner'),radiusAt(s1,x,'outer'),.54);
    const startR = mix(s1.innerRear,s1.outerRear,.54);
    const endR = s2.innerFront-13;
    if(x<s2.front) {
      // Stay inside the collecting cone as it approaches the second centre bore.
      const u = (x-s1.rear)/(s2.front-s1.rear);
      return Math.min(mix(startR,endR,THREE.MathUtils.smoothstep(u,0,1)),collectorRadius(s1,x)-5);
    }
    return radiusAt(s2,x,'inner')-13;
  };
  // The axes of these slots are just inside the open section plane, centred
  // between two modelled plates. The mirrored lower path shows annular capture.
  const slot = (x: number) => mix(Math.PI/s1.count, Math.PI/s2.count,
    THREE.MathUtils.smoothstep(x,s1.rear,s2.front));
  return streamlines([
    {curve:new StreamPath(s1.front-22,s2.rear-14,external(.39),slot),heating:[s1.finFront,s1.finRear],phase:.1,arrowCount:5},
    {curve:new StreamPath(s1.front-6,s2.rear-26,external(.46),x=>Math.PI-slot(x)),heating:[s1.finFront,s1.finRear],phase:.23,arrowCount:4},
    {curve:new StreamPath(s1.front+18,s2.rear-46,spent,Math.PI/s1.count),phase:.37,arrowCount:4,thin:true},
  ]);
}

export function createPreheatFlow() {
  const stage = STAGES[0];
  const leaveCase = 595;
  const entryRadius = (x: number) => mix(radiusAt(stage,x,'inner'),radiusAt(stage,x,'outer'),.58);
  // Air sweeps the sides of the fixed ribs, between neighbouring ribs.
  const grooveRadius = (x: number) => coneRadiusAt(x) + 5 + .58 * coneFinHeightAt(x);
  const startRadius = grooveRadius(leaveCase);
  const endRadius = entryRadius(stage.front);
  const span = stage.front - leaveCase;
  const startSlope = (grooveRadius(leaveCase + .1) - grooveRadius(leaveCase - .1)) / .2;
  const endSlope = (entryRadius(stage.rear) - endRadius) / stage.length;
  const radius = (x: number) => {
    if (x <= leaveCase) return grooveRadius(x);
    if (x >= stage.front) return entryRadius(x);
    // Match the tangent at both ends of the transition into the first stack.
    const u = (x - leaveCase) / span, v = 1 - u;
    return v*v*((1+2*u)*startRadius + u*span*startSlope)
      + u*u*((3-2*u)*endRadius - v*span*endSlope);
  };
  // The main motor and the compressor have staggered axial ribs. Cross
  // between their channels in the rib-free gap at the casing seam.
  const gapAngle = (x:number) =>
    (Math.PI/28) * (1 - THREE.MathUtils.smoothstep(x,413,460))
    + Math.PI/stage.count * THREE.MathUtils.smoothstep(x,610,stage.front);
  return streamlines([
    {curve:new StreamPath(282,stage.rear-8,radius,gapAngle),heating:[282,leaveCase],phase:.24,arrowCount:5},
    {curve:new StreamPath(292,stage.rear-32,radius,x=>Math.PI-gapAngle(x)),heating:[292,leaveCase],phase:.62,arrowCount:4,thin:true},
  ],true);
}
