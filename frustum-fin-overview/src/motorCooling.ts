import * as THREE from 'three';

type Mode = 'ground' | 'altitude';
const V = (x:number,y:number,z:number) => new THREE.Vector3(x,y,z);
const tau = 2*Math.PI;
const motorPass = {front:330, rear:367, radius:152, tube:3, gap:.048};
const valveX = motorPass.front, valveY = 18.5, coolantZ = 185;

function finish(color:string, metalness:number, roughness:number) {
  const material = new THREE.MeshStandardMaterial({color,metalness,roughness});
  material.userData.keepColor = true;
  return material;
}

export function createMotorCooling() {
  const group = new THREE.Group();
  group.name = '电机环形液冷回路与液氢换热器';
  // Local +Z points between the motor fins. Both tube risers depart through
  // this gap; the two complete circumferential passes follow the actual bores.
  group.rotation.x = -Math.PI/28;
  const coolant = finish('#2da9b3',.42,.32);
  const fuelIn = finish('#307d56',.38,.34);
  const fuelOut = finish('#72b890',.38,.34);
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
  const {front,rear,radius,tube,gap} = motorPass;
  const at = (x:number,a:number)=>V(x,radius*Math.sin(a),radius*Math.cos(a));
  function horseshoe(x:number, sign:number) {
    const points=Array.from({length:129},(_,i)=>at(x,sign*(gap+(tau-2*gap)*i/128)));
    return new THREE.CatmullRomCurve3(points);
  }
  pipe('前周向冷却管',horseshoe(front,-1),180,tube,coolant);
  pipe('后周向冷却管',horseshoe(rear,1),180,tube,coolant);
  // Each fin penetration has a short conducting sleeve around the coolant
  // tube. The two collars sit outside the rib faces.
  const sleeveSection = [[3.0,-5.25],[4.38,-5.25],[4.38,-4.75],[4.06,-4.4],
    [4.06,4.4],[4.38,4.75],[4.38,5.25],[3.0,5.25],[3.0,-5.25]];
  const boreSleeves=new THREE.InstancedMesh(new THREE.LatheGeometry(
    sleeveSection.map(([r,h])=>new THREE.Vector2(r,h)),24),alloy,56);
  boreSleeves.name='穿肋导热衬套';
  const instance=new THREE.Matrix4();
  for (const [j,x] of [front,rear].entries()) {
    for(let i=0;i<28;i++) {
      const a=(i+.5)*tau/28;
      instance.makeRotationX(-a).setPosition(at(x,a));
      boreSleeves.setMatrixAt(j*28+i,instance);
    }
  }
  boreSleeves.instanceMatrix.needsUpdate=true;
  group.add(boreSleeves);
  // Join the two positive-Y ends in series. The gap is large enough to bring
  // the supply and return off their negative-Y ends and over the rib crowns.
  pipe('两道环管的跨接弯头',elbowPath([at(front,gap),V(front,.7,radius),
    V(rear,.7,radius),at(rear,gap)],5.6),52,tube,coolant);
  for(const [x,end] of [[front,5],[rear,33]]){
    const path = new THREE.CurvePath<THREE.Vector3>();
    path.add(new THREE.CubicBezierCurve3(at(x,-gap),V(x,-3.1,152.1),V(x,-1.5,157),V(x,-1.5,160.5)));
    path.add(new THREE.LineCurve3(V(x,-1.5,160.5),V(x,-1.5,178.5)));
    path.add(new THREE.QuadraticBezierCurve3(V(x,-1.5,178.5),V(x,-1.5,coolantZ),V(x,5,coolantZ)));
    if(end>5) path.add(new THREE.LineCurve3(V(x,5,coolantZ),V(x,end,coolantZ)));
    pipe(x===front?'通往蝶阀的冷却液管':'换热器回液接管',path,48,tube,coolant);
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
  // Terminate at the fuel subsystem boundary shown in this local assembly.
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
  for(const x of [front,rear]) {
    sleeve('冷却液接头',[[29.8,2.4,3.8],[30.9,2.4,4.45],[33.4,2.4,4.45]],alloy,x,0,coolantZ);
  }
  for(const [x,port,direction,mat] of [[326,302,-1,fuelIn],[367,389,1,fuelOut]] as const) {
    sleeve('氢侧密封接头',[[68.6,2.0,4.25],[71.1,2.0,4.25],[72,2,3.2]],alloy,x,0,fuelZ);
    pipe(direction<0?'液氢入口接管':'氢侧出口接管',elbowPath([
      V(x,69,fuelZ),V(x,83.5,fuelZ),V(port,83.5,fuelZ)],6.5),32,2.75,mat);
    const terminal=sleeve(direction<0?'液氢入口外接管口':'氢侧出口外接管口',
      [[-2.2,2.0,3.2],[-1,2,4.2],[1.8,2,4.2],[2.5,2,3.55]],mat,port,83.5,fuelZ);
    terminal.rotation.z=-direction*Math.PI/2;
  }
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
