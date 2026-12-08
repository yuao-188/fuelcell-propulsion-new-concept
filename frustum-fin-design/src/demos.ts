import * as THREE from 'three';
import { STAGES, radiusAt, inletHoodRadius, collectorRadius } from './stacks';
import { coneRadiusAt } from './front';

const V = THREE.Vector3;
const clamp01 = (v: number) => THREE.MathUtils.clamp(v, 0, 1);
const mix = THREE.MathUtils.lerp;
type Point = [number, number];

function metal(color: string, roughness: number, metalness: number) {
  return new THREE.MeshStandardMaterial({color, roughness, metalness, side: THREE.DoubleSide});
}

// The local y coordinate follows the taper of the outer and inner dry edges.
function cellY(x: number, level: number) {
  return level - 0.1 * x;
}

function sheet(parent: THREE.Group, name: string, points: Point[], backZ: number, depth: number, material: THREE.Material) {
  const path = new THREE.Shape();
  points.forEach(([x, y], index) => {
    if (index === 0) path.moveTo(x, cellY(x,y));
    else path.lineTo(x, cellY(x,y));
  });
  path.closePath();
  const geom = new THREE.ExtrudeGeometry(path, {depth, bevelEnabled:false, curveSegments:2});
  const mesh = new THREE.Mesh(geom,material);
  mesh.position.z = backZ;
  mesh.name = name;
  parent.add(mesh);
  return mesh;
}

function block(parent: THREE.Group, name: string, x: number, y: number, z: number,
  width: number, height: number, depth: number, material: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth),material);
  mesh.name = name;
  mesh.position.set(x,y,z);
  parent.add(mesh);
  return mesh;
}

const perimeter: Point[] = [
  [-120,-44.8],[-116,-48.8],[116,-48.8],[120,-44.8],
  [120,44.8],[116,48.8],[-116,48.8],[-120,44.8],
];

// Stepped cutaway of the plate pack keeps the contact faces together while
// exposing the gasket and electrode in a single view.
function cutLayer(cutX: number, cutY: number): Point[] {
  return [
    [cutX,-48.8],[116,-48.8],[120,-44.8],[120,44.8],[116,48.8],
    [-116,48.8],[-120,44.8],[-120,cutY], [cutX-4,cutY],[cutX,cutY-4],
  ];
}

export function createCell() {
  const group = new THREE.Group();
  group.name = '单电池翅片与导槽';
  const graphite = metal('#36454a',.46,.26);
  const gasket = metal('#202c31',.77,.06);
  const membrane = metal('#4a9191',.57,.16);
  const ditch = metal('#202f35',.67,.18);
  const channelLand = metal('#536267',.49,.28);
  const rail = metal('#cdd8db',.32,.58);
  const saddle = metal('#788b91',.42,.52);
  const copper = metal('#cf854b',.33,.58);

  sheet(group,'背侧单极板',perimeter,-4.8,2.6,graphite);
  sheet(group,'下密封垫',cutLayer(-104, -29),-2.2,.75,gasket);
  sheet(group,'膜电极',cutLayer(-96,-17),-1.45,1.65,membrane);
  sheet(group,'上密封垫',cutLayer(-68,7),.2,.75,gasket);
  sheet(group,'固定翅片侧单极板',cutLayer(-61,15),.95,2.5,graphite);

  // Low-relief channels leave the upper-right strip clear for the dry guide.
  // Their silhouette follows the stepped section of the face plate.
  for (let i=0;i<13;i++) {
    const h = -36+i*5.1;
    const a = h<17 ? -55 : -106;
    const b = h>14 ? 43 : 105;
    sheet(group,'流场槽底',[[a,h],[b,h],[b+1.9,h+1.5],[a+1.1,h+1.5]],3.45,.10,ditch);
    sheet(group,'流场脊面',[[a+1.4,h+2],[b-1,h+2],[b+.3,h+2.75],[a+2.7,h+2.75]],3.45,.21,channelLand);
  }

  // The seat is attached on ONE plate, outside the illustrated active field.
  // The two folded rails face inward. The fin root runs behind their lips.
  const x0 = 50.4, x1 = 91.2;
  sheet(group,'导槽固定座',[[x0-4,21],[x1+4,21],[x1+4,46.8],[x0-4,46.8]],3.45,.85,saddle);
  const fin = new THREE.Group();
  group.add(fin);
  const finFace: Point[] = [[x0+2,21.8],[x1-2,21.8],[x1-2,45.7],
    [x1-4,48.15],[x0+4,48.15],[x0+2,45.7]];
  sheet(fin,'径向活动翅片',finFace,4.55,1.15,copper);
  for (const [x,sign] of [[x0,1],[x1,-1]]) {
    sheet(group,'导槽侧壁',[[x-1.2,20.4],[x+1.2,20.4],[x+1.2,45.2],[x-1.2,45.2]],4.3,2.05,rail);
    const tip = x+sign*3.8;
    sheet(group,'导槽压边',[[x,20.4],[tip,20.4],[tip,45.2],[x,45.2]],6.35,.70,rail);
    for (const y of [24,41.5]) {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(.83,.83,.22,10),saddle);
      screw.rotation.x = Math.PI / 2;
      screw.position.set(x,cellY(x,y),7.16);
      screw.name = '固定座紧固端';
      group.add(screw);
    }
  }
  sheet(group,'导槽底部限位',[[x0-1.2,19.6],[x1+1.2,19.6],[x1+1.2,21.3],[x0-1.2,21.3]],4.3,2.1,rail);
  // The moving tab rises along this visible dry-edge slot. At full deployment
  // its upper face just meets the stop, with a length of fin still captured.
  const tabX = x1-8;
  const tabY = cellY(tabX,24);
  block(fin,'限位滑块',tabX,tabY,6.12,3.2,2.4,.84,saddle);
  const stroke = .12*129.6;
  const stopY = tabY+stroke+2.1;
  block(group,'行程止挡',tabX,stopY,6.37,4.1,1.8,1.14,rail);
  block(group,'止挡固定臂',(tabX+x1)/2,stopY,7.24,x1-tabX+1.2,1.8,.6,rail);

  const finAnchor = {text:'活动翅片',point:new V(70,cellY(70,46),5.8)};
  const anchors = [
    {text:'单极板',point:new V(-31,cellY(-31,33),3.55)},
    {text:'膜电极',point:new V(-83,cellY(-83,-9),.25)},
    {text:'固定座与导槽',point:new V(x0,cellY(x0,28),7.1)},
    {text:'行程限位',point:new V(tabX,tabY+stroke+2.1,6.8)},
    finAnchor,
  ];
  function setTravel(travel: number) {
    const lift = stroke*clamp01(travel);
    fin.position.y = lift;
    finAnchor.point.y = cellY(70,46)+lift;
  }
  return {group,anchors,setTravel};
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
  const lip = s1.front+.54*s1.length;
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
  const slot = Math.PI/s2.count;
  return streamlines([
    {curve:new StreamPath(s1.front-22,s2.rear-14,external(.39),slot),heating:[s1.finFront,s1.finRear],phase:.1,arrowCount:5},
    {curve:new StreamPath(s1.front-6,s2.rear-26,external(.46),Math.PI-slot),heating:[s1.finFront,s1.finRear],phase:.23,arrowCount:4},
    {curve:new StreamPath(s1.front+18,s2.rear-46,spent,Math.PI/s1.count),phase:.37,arrowCount:4,thin:true},
  ]);
}

export function createPreheatFlow() {
  const s1 = STAGES[0];
  const r = (x:number) => {
    if(x<=595) return coneRadiusAt(x)+6.4+4*Math.sin(Math.PI*clamp01((x-461)/222));
    const r595=coneRadiusAt(595)+6.4+4*Math.sin(Math.PI*(595-461)/222);
    const rEntry = mix(s1.innerFront,s1.outerFront,.58);
    if(x<s1.front) return mix(r595,rEntry,THREE.MathUtils.smoothstep(x,595,s1.front));
    return mix(radiusAt(s1,x,'inner'),radiusAt(s1,x,'outer'),.58);
  };
  const gapAngle = (x:number) => Math.PI/s1.count*THREE.MathUtils.smoothstep(x,610,s1.front);
  return streamlines([
    {curve:new StreamPath(406,s1.rear-8,r,gapAngle),heating:[463,605],phase:.24,arrowCount:5},
    {curve:new StreamPath(416,s1.rear-32,r,x=>Math.PI-gapAngle(x)),heating:[463,605],phase:.62,arrowCount:4,thin:true},
  ],true);
}
