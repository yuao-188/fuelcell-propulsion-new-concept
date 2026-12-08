import * as THREE from 'three';
import { fuelSidePort } from './stacks';
import { firstInletGlandWall, firstInletPorts } from './firstInlet';

type Mode = 'ground' | 'altitude';
const V = (x:number,y:number,z:number) => new THREE.Vector3(x,y,z);
const tau = 2*Math.PI;
const motorPass = {stations:[312,335,358,381], radius:152, tube:3, gap:.055};
const valveX = 330, returnX = 367, valveY = 18.5, coolantZ = 185;
const mountingAngle = -Math.PI/28;

function finish(color:string, metalness:number, roughness:number) {
  const material = new THREE.MeshStandardMaterial({color,metalness,roughness});
  material.userData.keepColor = true;
  return material;
}

export function createMotorCooling() {
  const group = new THREE.Group();
  group.name = '电机环形液冷回路与液氢换热器';
  // Local +Z points between the motor fins. The risers and all three
  // crossover elbows use this uninterrupted angular gap.
  group.rotation.x = mountingAngle;
  const coolant = finish('#2da9b3',.42,.32);
  const fuelIn = finish('#216e62',.50,.32);
  const fuelOut = finish('#38ad6e',.40,.34);
  const alloy = finish('#99aab3',.68,.31);
  const dark = finish('#445962',.50,.36);
  const flangeMetal = finish('#718b97',.67,.30);
  const bladeMetal = finish('#d7b46d',.58,.32);
  const handleMetal = finish('#dd8b44',.4,.36);

  function mesh(parent:THREE.Object3D, name:string, geo:THREE.BufferGeometry,
    mat:THREE.Material, x=0,y=0,z=0) {
    const part = new THREE.Mesh(geo,mat);
    part.name = name;
    part.position.set(x,y,z);
    parent.add(part);
    return part;
  }
  // Each (inside, outside) pair gives the radial section at a given axial station.
  // Rings are open at both ends so the closed valve face can be seen in the bore.
  function sleeve(name:string, stations:ReadonlyArray<readonly [number,number,number]>,
    mat:THREE.Material,x:number,y:number,z:number, arc=Math.PI*2,start=0) {
    const rim = stations.map(([h,,outer])=>new THREE.Vector2(outer,h));
    for(const [h,inner] of [...stations].reverse()) rim.push(new THREE.Vector2(inner,h));
    rim.push(rim[0].clone());
    return mesh(group,name,new THREE.LatheGeometry(rim,arc===tau?40:24,start,arc),mat,x,y,z);
  }
  function pipe(name:string,path:THREE.Curve<THREE.Vector3>,count:number,r:number,mat:THREE.Material) {
    return mesh(group,name,new THREE.TubeGeometry(path,count,r,12,false),mat);
  }
  function elbowPath(points:THREE.Vector3[], bend:number) {
    const path = new THREE.CurvePath<THREE.Vector3>();
    let p = points[0];
    for(let i=1;i<points.length-1;i++) {
      const c=points[i], before=points[i-1], after=points[i+1];
      const trim=Math.min(bend,c.distanceTo(before)/2,c.distanceTo(after)/2);
      const a=c.clone().addScaledVector(before.clone().sub(c).normalize(),trim);
      const b=c.clone().addScaledVector(after.clone().sub(c).normalize(),trim);
      path.add(new THREE.LineCurve3(p,a));
      path.add(new THREE.QuadraticBezierCurve3(a,c,b));
      p=b;
    }
    path.add(new THREE.LineCurve3(p,points[points.length-1]));
    return path;
  }
  const {stations,radius,tube,gap} = motorPass;
  const at = (x:number,a:number)=>V(x,radius*Math.sin(a),radius*Math.cos(a));
  function horseshoe(x:number, sign:number) {
    const points=Array.from({length:129},(_,i)=>at(x,sign*(gap+(tau-2*gap)*i/128)));
    return new THREE.CatmullRomCurve3(points);
  }
  stations.forEach((x,j)=>{
    pipe(`电机第${j+1}道周向冷却管`,horseshoe(x,j%2 ? 1 : -1),180,tube,coolant);
  });
  // Each fin penetration has a short conducting sleeve around the coolant
  // tube. The two collars sit outside the rib faces.
  const sleeveSection = [[3.0,-5.25],[4.38,-5.25],[4.38,-4.75],[4.06,-4.4],
    [4.06,4.4],[4.38,4.75],[4.38,5.25],[3.0,5.25],[3.0,-5.25]];
  const boreSleeves=new THREE.InstancedMesh(new THREE.LatheGeometry(
    sleeveSection.map(([r,h])=>new THREE.Vector2(r,h)),24),alloy,stations.length*28);
  boreSleeves.name='穿肋导热衬套';
  const instance=new THREE.Matrix4();
  for (const [j,x] of stations.entries()) {
    for(let i=0;i<28;i++) {
      const a=(i+.5)*tau/28;
      instance.makeRotationX(-a).setPosition(at(x,a));
      boreSleeves.setMatrixAt(j*28+i,instance);
    }
  }
  boreSleeves.instanceMatrix.needsUpdate=true;
  group.add(boreSleeves);
  for (let j=1;j<stations.length;j++) {
    const sign=j%2 ? 1 : -1, start=stations[j-1], end=stations[j];
    pipe('冷却环管串联弯头',elbowPath([at(start,sign*gap),V(start,sign*3.5,radius),
      V(end,sign*3.5,radius),at(end,sign*gap)],5),36,tube,coolant);
  }
  for(const [x,port,end] of [[stations[0],valveX,5],[stations[3],returnX,33]]){
    const path = new THREE.CurvePath<THREE.Vector3>();
    path.add(new THREE.CubicBezierCurve3(at(x,-gap),V(x,-3.1,152.1),V(x,-1.5,157),V(x,-1.5,160.5)));
    path.add(elbowPath([V(x,-1.5,160.5),V(x,-1.5,172),V(port,-1.5,172),
      V(port,-1.5,coolantZ),V(port,5,coolantZ)],5));
    if(end>5) path.add(new THREE.LineCurve3(V(port,5,coolantZ),V(port,end,coolantZ)));
    pipe(port===valveX?'通往蝶阀的冷却液管':'换热器回液接管',path,64,tube,coolant);
  }

  // The disk is transverse to local Y when shut and parallel to the coolant
  // passage when open. The spindle and lever rotate with that same disk.
  const shellSection = [[-7.3,6.8,8.05],[7.3,6.8,8.05]] as const;
  const intact = sleeve('蝶阀阀体',shellSection,flangeMetal,valveX,valveY,coolantZ);
  const cut = sleeve('蝶阀剖开阀体',shellSection,flangeMetal,valveX,valveY,coolantZ,Math.PI,Math.PI/2);
  for(const side of [-1,1]) {
    mesh(cut,'剖面壁厚',new THREE.BoxGeometry(1.25,14.6,.18),flangeMetal,side*7.425,0,0);
    const flangeY=valveY+side*7.95;
    sleeve('蝶阀环形连接法兰',[[-.65,6.8,9.25],[.65,6.8,9.25]],alloy,valveX,flangeY,coolantZ);
    for(let i=0;i<6;i++) {
      const a=(i+.5)*tau/6;
      mesh(group,'法兰螺栓头',new THREE.CylinderGeometry(.66,.66,.60,6),dark,
        valveX+8.35*Math.sin(a),flangeY+side*.94,coolantZ+8.35*Math.cos(a));
    }
  }
  sleeve('蝶阀进口收口',[[5,2.4,3],[9.9,6.8,8.05]],coolant,valveX,0,coolantZ);
  sleeve('蝶阀出口收口',[[27.1,6.8,8.05],[31.1,2.4,3],[33,2.4,3]],
    coolant,valveX,0,coolantZ);
  const rotor = new THREE.Group();
  rotor.name='蝶板、阀轴及位置指示柄';
  rotor.position.set(valveX,valveY,coolantZ);
  group.add(rotor);
  mesh(rotor,'蝶板',new THREE.CylinderGeometry(6.68,6.68,.84,40),bladeMetal);
  mesh(rotor,'贯通阀轴',new THREE.CylinderGeometry(.78,.78,19,16),dark,1.2)
    .rotation.z=Math.PI/2;
  mesh(rotor,'阀轴端盖',new THREE.CylinderGeometry(1.65,1.65,2.9,20),alloy,9.9)
    .rotation.z=Math.PI/2;
  mesh(rotor,'阀位指示柄',new THREE.CapsuleGeometry(.85,7.1,4,10),handleMetal,10.1,0,3.5)
    .rotation.x=Math.PI/2;

  // The fuel-side couplings are on the opposite header of the plate pack.
  const cx=347.5, cy=51, fuelZ=194.5;
  function plate(w:number,h:number,d:number) {
    const a=w/2,b=h/2,c=2.6;
    const outline=new THREE.Shape();
    outline.moveTo(-a+c,-b);outline.lineTo(a-c,-b);outline.lineTo(a,-b+c);
    outline.lineTo(a,b-c);outline.lineTo(a-c,b);outline.lineTo(-a+c,b);
    outline.lineTo(-a,b-c);outline.lineTo(-a,-b+c);outline.closePath();
    return new THREE.ExtrudeGeometry(outline,{depth:d,bevelEnabled:false});
  }
  // Alternating metallic sheets and sealed channel edges expose the laminated
  // body of the exchanger. The four raised unions are keyed by their circuit.
  mesh(group,'换热器背压板',plate(60,36,2.4),flangeMetal,cx,cy,179.7);
  const sealGeo=plate(56.8,34.3,1.0), sheetGeo=plate(59,36,.75);
  for(let i=0;i<9;i++) {
    const z=182.1+i*1.75;
    mesh(group,'隔壁换热器密封流道边缘',sealGeo,dark,cx,cy,z);
    mesh(group,'隔壁换热片',sheetGeo,alloy,cx,cy,z+1);
  }
  mesh(group,'换热器前压板',plate(60,36,2.4),flangeMetal,cx,cy,197.85);
  for(const x of [cx-24.5,cx+24.5]) for(const y of [cy-12.6,cy+12.6]) {
    mesh(group,'换热器拉杆螺母',new THREE.CylinderGeometry(1.9,2,1.2,6),alloy,x,y,200.8)
      .rotation.x=Math.PI/2;
  }
  for(const x of [valveX,returnX]) {
    sleeve('冷却液接头',[[29.8,2.4,3.8],[30.9,2.4,4.45],[33.4,2.4,4.45]],alloy,x,0,coolantZ);
  }
  const xAxis=V(1,0,0), yAxis=V(0,1,0);
  const local=(world:THREE.Vector3)=>world.clone().applyAxisAngle(xAxis,-mountingAngle);
  const radial=(x:number,r:number,a:number)=>local(V(x,r*Math.cos(a),r*Math.sin(a)));
  const alignedSleeve=(name:string,at:THREE.Vector3,axis:THREE.Vector3,
    profile:ReadonlyArray<readonly [number,number,number]>,mat:THREE.Material)=>{
    const fitting=sleeve(name,profile,mat,at.x,at.y,at.z);
    fitting.quaternion.setFromUnitVectors(yAxis,axis);
    return fitting;
  };
  const union=(center:THREE.Vector3,axis:THREE.Vector3,r:number,name:string)=>{
    alignedSleeve(name,center,axis,[
      [-6,r-.12,r+.35],[-5,r-.12,r+1.35],[-3.2,r-.12,r+1.35],
      [-2.7,r-.12,r+.55],[2.7,r-.12,r+.55],[3.2,r-.12,r+1.35],
      [5,r-.12,r+1.35],[6,r-.12,r+.35]],alloy);
  };
  const distributionPort=fuelSidePort();
  const sideX=distributionPort.x;
  const inletX=sideX+29, inletY=55, inletZ=distributionPort.z+41;
  const aircraftInlet=local(V(inletX,inletY,inletZ));
  const positiveZ=local(V(0,0,1));
  alignedSleeve('机体液氢进口对接法兰',aircraftInlet,positiveZ,[
    [-11,4.35,5],[-8,4.35,6.8],[-5,4.35,7.6],[-4,4.35,12],[-1.2,4.35,12],
    [-.8,4.35,10.2],[.8,4.35,10.2],[1.2,4.35,12],[4,4.35,12],[5,4.35,7.6],
    [9,4.35,6.3],[11,4.35,5.3]],flangeMetal);
  for(let i=0;i<6;i++){
    const a=i*tau/6;
    for(const side of [-1,1]){
      const p=local(V(inletX+9.2*Math.cos(a),inletY+9.2*Math.sin(a),inletZ+side*4.7));
      mesh(group,'来氢法兰紧固件',new THREE.CylinderGeometry(.98,.98,1.4,6),alloy,p.x,p.y,p.z)
        .quaternion.setFromUnitVectors(yAxis,positiveZ);
    }
  }
  const airframeLead=[aircraftInlet.clone().addScaledVector(positiveZ,10.8),
    local(V(inletX,inletY,inletZ+24)),local(V(inletX,81,inletZ+40)),local(V(inletX,110,inletZ+40))];
  pipe('机体液氢供给管',elbowPath(airframeLead,9),48,4.65,fuelIn);
  union(airframeLead[3].clone().lerp(airframeLead[2],.3),local(V(0,1,0)),4.65,'机体来氢管接箍');

  for(const inlet of [true,false]){
    const headerX=inlet ? 326 : 367;
    const {x:glandX,angle}=inlet ? firstInletPorts.inlet : firstInletPorts.outlet;
    const lane=inlet ? .95 : 1.25;
    const r=inlet ? 4.35 : 3;
    const mat=inlet ? fuelIn : fuelOut;
    const glandAxis=radial(0,1,angle);
    const {inner,outer}=firstInletGlandWall, middle=(inner+outer)/2, half=(outer-inner)/2;
    const glandCenter=radial(glandX,middle,angle);
    alignedSleeve('穿一级导流罩的密封隔套',glandCenter,glandAxis,[
      [-half-2.7,r+.1,5.4],[-half-2.3,r+.1,6.6],[-half-.2,r+.1,6.6],
      [-half+.1,r+.1,5.35],[half-.1,r+.1,5.35],[half+.2,r+.1,7.1],
      [half+1.8,r+.1,7.1],[half+2.6,r+.1,5.75],[half+4,r+.1,5.2]],flangeMetal);
    sleeve('换热器氢侧密封接头',[[68.6,2.65,4.6],[71.1,2.65,4.6],[73,2.65,3.7]],
      alloy,headerX,0,fuelZ);
    const transition=radial(glandX,216,angle);
    pipe(inlet?'液氢进口弯头':'换热后供氢弯头',elbowPath([
      V(headerX,69,fuelZ),V(headerX,82,fuelZ),transition,
      radial(glandX,220,angle)],4.8),48,2.75,mat);
    alignedSleeve(inlet?'液氢保温层收口':'换热后氢管过渡接头',radial(glandX,222,angle),glandAxis,
      [[-2,2.55,2.75],[-.2,2.55,r+.3],[2,2.55,r+.3],[2.5,2.55,r]],alloy);

    // Run both pipes on the outside of the shrouds. The gland crossings and
    // the stage-two supply nipple are axial/radial mates with real apertures.
    const laneStart=glandX+37;
    const waypoints=[radial(glandX,224.5,angle),radial(glandX,251,angle),
      radial(laneStart,251,lane),radial(464,251,lane),radial(702,223,lane),
      radial(770,220,lane),radial(1020,220,lane),radial(1120,224,lane)];
    if (inlet){
      waypoints.push(local(V(inletX-53,101,inletZ-31)),local(V(inletX,76,inletZ-31)),
        local(V(inletX,inletY,inletZ-24)),aircraftInlet.clone().addScaledVector(positiveZ,-10.8));
    } else {
      waypoints.push(local(V(sideX-40,47,distributionPort.z+21)),local(V(sideX,32,distributionPort.z+21)),
        local(V(sideX,0,distributionPort.z+21)),local(distributionPort));
    }
    pipe(inlet?'机体液氢进口至换热器的绝热管':'换热器出口至二级后供氢总管',
      elbowPath(waypoints,9),260,r,mat);
    for(const x of [laneStart+15,816,981]){
      union(radial(x,x<500 ? 251 : 220,lane),xAxis,r,inlet?'液氢绝热接箍':'供氢管活接头');
    }
  }
  alignedSleeve('二级后侧供氢总管连接螺帽',local(distributionPort),positiveZ,
    [[.1,3.15,4.15],[1.5,3.15,5.1],[5,3.15,5.1],[6.5,3.15,3.7]],alloy);
  const finHalfPitch=Math.PI/28;
  for(const x of [321,374]) {
    const crown=V(x,165*Math.sin(finHalfPitch),165*Math.cos(finHalfPitch));
    const seat=V(x,37,180.4);
    const vector=seat.clone().sub(crown);
    const bracket=mesh(group,'换热器安装脚',new THREE.BoxGeometry(3.5,vector.length(),2.3),
      flangeMetal);
    bracket.position.copy(crown).lerp(seat,.5);
    bracket.quaternion.setFromUnitVectors(V(0,1,0),vector.normalize());
  }

  function setSection(half:boolean) {
    intact.visible=!half;
    cut.visible=half;
  }
  function setMode(mode:Mode) {
    const enabled=mode==='ground';
    rotor.rotation.x=enabled?-Math.PI/2:0;
    coolant.color.set(enabled?'#2da9b3':'#748a90');
  }
  setSection(false);
  setMode('ground');
  return {group,setMode,setSection};
}
