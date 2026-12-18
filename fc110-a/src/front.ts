import * as T from 'three'
import {base} from './design'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'

type FrontLayers={
  nacelle:boolean, compressorCase:boolean,
  fan?:boolean, stator?:boolean, motor?:boolean, compressor?:boolean
}
type P=[number,number]
const tau=Math.PI*2
const sample=<A,>(n:number,f:(t:number)=>A)=>Array.from({length:n+1},(_,i)=>f(i/n))
const chord=(u:number)=>.5-.5*Math.cos(Math.PI*u)
function sharedStations(points:number[]){
  return points.concat([0,1]).sort((a,b)=>a-b).filter((v,i,a)=>i===0||v-a[i-1]>.00001)
}
const bladeStations=sharedStations([...sample(36,chord),...sample(36,s=>.365+.635*chord(s))])
const vaneStations=sharedStations([...sample(32,s=>s),...sample(20,s=>.055+.57*chord(s))])
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t
function cubic(a:P,b:P,c:P,d:P){
  return (t:number):P=>{
    const u=1-t
    const f=(i:number)=>u*u*u*a[i]+3*t*u*u*b[i]+3*t*t*u*c[i]+t*t*t*d[i]
    return [f(0),f(1)]
  }
}
const arc=(a:P,b:P,c:P,d:P)=>sample(22,cubic(a,b,c,d))
const at=(x:number,r:number,t:number)=>[x,r*Math.cos(t),r*Math.sin(t)]
function geometry(pos:number[],ix:number[]){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setIndex(ix)
  g.computeVertexNormals()
  return g
}

// Revolve closed meridians, including the radial portion of the diffuser.
// Smooth the normals along the contours but break them at machined shoulders.
export function turned(path:P[],half:boolean){
  const pos:number[]=[],ix:number[]=[]
  const n=half?96:192, m=path.length
  const area=T.ShapeUtils.area(path.map(([x,r])=>new T.Vector2(x,r)))
  const ring=([x,r]:P)=>{
    const first=pos.length/3
    for(let i=0;i<=n;i++)pos.push(...at(x,r,-i*tau/192))
    return first
  }
  let prev=-1
  for(let j=0;j<m;j++){
    const [ax,ar]=path[(j+m-1)%m],a=path[j],b=path[(j+1)%m]
    const dot=(a[0]-ax)*(b[0]-a[0])+(a[1]-ar)*(b[1]-a[1])
    const len=Math.hypot(a[0]-ax,a[1]-ar)*Math.hypot(b[0]-a[0],b[1]-a[1])
    const first=prev>=0&&dot>.93*len?prev:ring(a)
    prev=ring(b)
    for(let i=0;i<n;i++){
      const l=first+i,r=prev+i
      if(area>0)ix.push(l,l+1,r,r,l+1,r+1)
      else ix.push(l,r,l+1,r,r+1,l+1)
    }
  }
  if(half){
    const faces=T.ShapeUtils.triangulateShape(path.map(([x,r])=>new T.Vector2(x,r)),[])
    for(const sign of [1,-1]){
      const off=pos.length/3
      path.forEach(([x,r])=>pos.push(x,sign*r,0))
      for(const [i,j,k] of faces)ix.push(off+i,off+(sign>0?j:k),off+(sign>0?k:j))
    }
  }
  return geometry(pos,ix)
}

// Each section has rounded leading and trailing edges and is closed at both ends.
function sweptBlade(n:number,m:number,position:(s:number,t:number,side:number)=>number[]){
  const points:number[]=[],faces:number[]=[]
  const columns=n*2
  for(let k=0;k<=m;k++){
    for(let i=0;i<columns;i++){
      const a=i*Math.PI/n
      points.push(...position(.5-.5*Math.cos(a),k/m,i<n?1:-1))
      if(k===0)continue
      const p=k*columns+i,q=k*columns+(i+1)%columns
      faces.push(p-columns,p,q,q,q-columns,p-columns)
    }
  }
  for(const end of [0,m]){
    const edge=points.length/3
    for(let i=0;i<columns*3;i++)points.push(points[end*columns*3+i])
    for(let i=0;i<n;i++){
      const a=edge+i,b=a+1,c=edge+((columns-i)%columns),d=edge+columns-i-1
      if(i>0)end?faces.push(a,b,c):faces.push(a,c,b)
      if(i<n-1)end?faces.push(b,d,c):faces.push(b,c,d)
    }
  }
  return geometry(points,faces)
}

// The 16-bladed fan discharges with negative circumferential velocity.
// Camber decreases toward the blade tip, and each vane exits nearly axially.
function exitGuideVane(){
  return sweptBlade(22,14,(u,h,side)=>{
    const r=159+(600.35-159)*h
    const camber=(21-10*h)*(1-u)**2
    const thickness=(3.65-1.85*h)*Math.sqrt(u*(1-u))*(2.9-1.83*u)
    const x=235+u*50+Math.sin(Math.PI*h)*4.3
    const t=(camber+thickness*side-7+3.2*h)/r-.021*Math.sin(Math.PI*h)
    return at(x,r,t)
  })
}

// x/r in mm. The inducer admits flow axially at x495 and the exducer
// discharges radially at r104. Both blade rows share the same meridian.
const hub=cubic([495,20],[534,20],[550,50],[550,104])
const shroud=cubic([495,84],[514,84],[534,89],[534,104])
function impellerBlade(splitter:boolean){
  return sweptBlade(36,10,(u,h,side)=>{
    const t=splitter ? .365+.635*u : u
    const [a,b]=hub(t),[c,d]=shroud(t)
    const x=lerp(a,c+.7*t,h),r=lerp(b,d-.7*(1-t),h)
    const sweep=-(.73*t+.33*t*t)+.39*h*(1-t)**2
    const thickness=(splitter ? .88 : 1.03)*(1-.35*h)*Math.sqrt(4*u*(1-u))*(1.34-.76*u)
    return at(x,r,sweep+side*thickness/r)
  })
}

export async function createFront(url = new URL('./assets/front.glb',document.baseURI).href){
  const group=new T.Group()
  group.name='推进风扇、出口静叶、主电机和一级离心压气机'
  function layer(name:string){
    const g=new T.Group()
    g.name=name;group.add(g)
    return g
  }
  const fan=layer('轴流推进风扇'),nacelle=layer('前端短涵道')
  const stator=layer('出口导向静叶与内外座环'),motor=layer('主电机及固定机匣')
  const compressor=layer('单级离心压气机'),casing=layer('压气机环形取气罩和集气外壳')
  const sectionPlane=new T.Plane(new T.Vector3(0,0,-1),0)
  const clipped=new Set<T.Material>()
  const sectional:{object:T.Mesh,full:T.BufferGeometry,half:T.BufferGeometry}[]=[]
  const gltf=await new GLTFLoader().loadAsync(url)
  const original=new Set<T.Material>()
  const keep:T.Mesh[]=[]
  gltf.scene.traverse(obj=>{
    if(!(obj instanceof T.Mesh))return
    const id=obj.userData.id||obj.name
    original.add(obj.material)
    if(id==='fan'||id==='fan-spinner'||id.startsWith('motor-')||id==='main-motor'||id.startsWith('outer-shell'))keep.push(obj)
    else obj.geometry.dispose()
  })
  for(const obj of keep){
    const id=obj.userData.id||obj.name
    const target=id.startsWith('outer-shell')?nacelle:id.startsWith('fan')?fan:motor
    const m=(obj.material as T.MeshStandardMaterial).clone()
    m.envMapIntensity=.85
    if(target===nacelle){
      m.color.set(id==='outer-shell'?'#bdc7ce':'#d3dae0')
      m.side=T.DoubleSide;m.clipShadows=true;clipped.add(m)
    }
    obj.material=m
    target.add(obj)
  }
  original.forEach(m=>m.dispose())

  const metal=(color:string,finish='casing-satin')=>{
    const mat=new T.MeshStandardMaterial({color,metalness:.75,roughness:.32,side:T.DoubleSide})
    mat.userData.finish=finish
    return mat
  }
  const silver=metal('#bdccd5','machined-aluminium'),dark=metal('#425866')
  const bronze=metal('#c49752'),navy=metal('#36556b')
  const gold=metal('#bc8d46'),steel=metal('#8c9fab'),wheel=metal('#d6e1e8','machined-aluminium')
  const seal=metal('#283945'),sky=metal('#94b3c4')
  function part(parent:T.Group,name:string,g:T.BufferGeometry,material:T.MeshStandardMaterial){
    const obj=new T.Mesh(g,material)
    obj.name=name;obj.userData={id:name,finish:material.userData.finish}
    parent.add(obj)
    return obj
  }
  function shell(parent:T.Group,name:string,path:P[],mat:T.MeshStandardMaterial,cut=true){
    const obj=part(parent,name,turned(path,false),mat)
    if(cut)sectional.push({object:obj,full:obj.geometry,half:turned(path,true)})
    return obj
  }
  function sleeve(parent:T.Group,name:string,a:number,b:number,ri:number,ro:number,mat:T.MeshStandardMaterial,cut=true){
    shell(parent,name,[[a,ri],[a,ro],[b,ro],[b,ri]],mat,cut)
  }
  function radial(parent:T.Group,name:string,g:T.BufferGeometry,mat:T.MeshStandardMaterial,count:number,phase=.5,cut=true){
    const m=mat.clone()
    if(cut){clipped.add(m);m.clipShadows=true}
    const mesh=new T.InstancedMesh(g,m,count)
    mesh.name=name;mesh.userData={id:name,finish:m.userData.finish}
    const rot=new T.Matrix4()
    for(let i=0;i<count;i++)mesh.setMatrixAt(i,rot.makeRotationX((i+phase)*tau/count))
    parent.add(mesh)
  }
  function bolts(parent:T.Group,x:number,r:number,n:number,radius:number,length:number){
    const geom=new T.CylinderGeometry(radius*.93,radius,length,6)
    geom.translate(x,r+length*.5,0)
    radial(parent,'径向六角紧固件',geom,silver,n,0)
  }

  // The bearing fairing bridges the blade root to the stationary casing.
  // A 1 mm running gap is left behind the rotating fan hub.
  shell(motor,'固定机匣前整流肩',[
    ...arc([199,120.8],[211,121],[216,156],[232,156]),
    [264,156],[264,151],[232,151],...arc([231,151],[216,149],[214,116],[199,116])
  ],navy)
  shell(motor,'电机前盖座',[[251.8,150],[251.8,151],[262.6,151],[262.6,150]],silver)
  shell(motor,'静叶根部固定机匣',[[264,151],[264,156],[287,156],
    ...arc([289,156],[298,156],[296,146],[305,146]),[305,144],[296,144],[287,151]],navy)
  shell(motor,'电机后机匣',[[363,144], ...arc([363,146],[375,146],[373,156],[385,156]),
     [438,156],[438,151],[385,151],[374,144]],navy)
  sleeve(motor,'电机后盖定位肩',421,430,150,151,silver)
  shell(stator,'静叶内座圈',[[231,156],[233,159],[287,159],[289,156]],steel)
  shell(stator,'静叶外座圈',[[230,604.875],[233,600.35],[287,600.35],[290,604.875]],steel)
  radial(stator,'出口整流静叶 · 30 片',exitGuideVane(),silver,30)
  bolts(stator,239,159,30,2,1.1)
  bolts(stator,281,159,30,2,1.1)
  sleeve(motor,'后端定位环',427,430,156,157.2,steel)

  // Inner boundary of the inlet folds around the back of the main motor.
  // Independent drive motor carried on the fixed forward bulkhead.
  shell(casing,'电机后取气环道内壁',[
    ...arc([438,156],[456,156],[464,22],[491,22]),[493,22],[493,19],
    ...arc([491,19],[460,19],[453,151],[438,151])
  ],navy)
  shell(compressor,'增压电机座',[[438.2,9],[438.2,30],[442,30],[445,24],[445,9]],steel,false)
  sleeve(compressor,'高速电机前端盖',445,448,8.2,24,silver,false)
  sleeve(compressor,'压气机驱动电机',448,473,8.2,17.8,dark,false)
  sleeve(compressor,'电机定子绕组',449,472,17.8,18.2,gold,false)
  for(let i=0;i<7;i++)sleeve(compressor,'电机叠片',449+3.3*i,451.8+3.3*i,18.2,18.8,bronze,false)
  sleeve(compressor,'高速电机后端盖',473,477,8.2,18.7,silver,false)
  sleeve(compressor,'前轴承座',477,492,12.5,18.95,steel,false)
  sleeve(compressor,'前轴承内圈',477,492,8.1,12.5,silver,false)
  sleeve(compressor,'主轴隔套',492,495,8.1,14,gold,false)
  sleeve(compressor,'增压短轴',438.2,584,.001,8,wheel,false)

  // Continuous axial-to-radial impeller, separate splitter blades at half pitch.
  shell(compressor,'离心叶轮轮毂与背盘',[
    [495,8.05],...bladeStations.map(hub),[553.25,104],[554,103.25],[554,79],
    ...arc([554,78],[554,54],[557,36],[557,23]),[557,8.05]
  ],steel,false)
  radial(compressor,'后弯主叶片 · 12 片',impellerBlade(false),wheel,12,0,false)
  radial(compressor,'短分流叶片 · 12 片',impellerBlade(true),wheel,12,.5,false)
  sleeve(compressor,'轮背压紧圈',557,561,8.05,16.2,wheel,false)
  sleeve(compressor,'轮背止动环',561,562.5,8.1,12.5,gold,false)

  // A non-rotating annular takeoff upstream of the motor rear cap.
  // No connection between the cathode collector and the stack cooling passage.
  shell(casing,'环形进气唇口',[
    [385,178],[382,178.4],[380.5,179.5],[380,180.6],[380.75,181.9],
    [382,182.6],[386,182.9],[396,182],[396,178]
  ],silver)
  shell(casing,'环形进气道外罩',[
    [396,178],...arc([427,178],[466,178],[464,84],[495,84]),
    ...arc([495,98],[465,98],[468,182],[427,182]),[396,182]
  ],navy)
  sleeve(casing,'进气罩前端搭接圈',398,402,182,183,steel)
  sleeve(casing,'进气罩后端搭接圈',414,420,182,183.5,steel)
  bolts(casing,417,183.5,24,1.7,1.0)
  const support=sweptBlade(12,1,(u,t,side)=>{
    const r=156+t*22
    return at(400+u*18,r,side*2.1*Math.sqrt(u*(1-u))/r)
  })
  radial(casing,'环形取气唇固定支片',support,steel,8)

  // The intake skin continues all the way to the diffuser shoulder.
  // Keep both sides tangent at the shroud join and the diffuser crown.
  const aftTurn=arc([554,156],[543,156],[537,148],[533,138])
  const aftSkin=arc([640,70],[603,70],[587,156],[554,156])
  shell(casing,'离心叶轮外罩与无叶扩压器前壁',[
    ...sample(36,shroud),[534,105],[537,138],
    ...arc([537,138.1],[537,147.2],[544.8,154],[554,154]),
    ...aftTurn,
    ...arc([533,138],[524.2,116],[520,98],[495,98]).slice(1)
  ],gold)

  // Both collector surfaces turn into the axial annulus. The outer
  // surface lands at the full diameter of the reaction-gas barrel.
  const back=cubic([554,145.5],[579,145.5],[597,54],[624,37])
  const outer=cubic([554,154],[583,154],[600,67.6],[640,67.6])
  shell(casing,'扩压器后壁和集气腔内锥',[
    [550,105],[546.5,138],
    ...arc([546.5,138.1],[546.5,142.2],[550,145.5],[554,145.5]),
    ...vaneStations.map(back).slice(1),
    ...arc([624,37],[640.2,26.8],[657,10],[657,.1]).slice(1),
    ...arc([653,.1],[653,9],[636,24.5],[621,34]),
    ...arc([621,34],[605,44.13],[594,77],[590,77]).slice(1),
    ...arc([590,77],[586,77],[587,16],[595,12]).slice(1),
    [582,12],[582,19],
    ...arc([582,22],[582,53],[568,141],[555,141]),[551,141],[549,137.5],[553.5,105]
  ],dark)
  const vanes=sweptBlade(20,8,(u,h,side)=>{
    const t=.055+u*.57
    const [x0,r0]=back(t),[x1,r1]=outer(t)
    const theta=(7*(1-u)**2+side*1.7*Math.sqrt(u*(1-u)))/lerp(r0,r1,h)
    return at(lerp(x0,x1,h),lerp(r0,r1,h),theta)
  })
  radial(casing,'集气腔转向导叶',vanes,sky,16)
  sleeve(compressor,'后轴承内圈',562.5,584,8.1,12,wheel,false)
  sleeve(compressor,'后轴承外圈',562.5,582,12,19,steel,false)
  sleeve(compressor,'后轴承封盖',584,595,.001,12,dark,false)
  sleeve(compressor,'后轴承封严圈',564,566,19,19.8,gold,false)

  shell(casing,'环形集气腔外壳',[
    ...vaneStations.map(outer),[648,67.6],[648,70],...aftSkin
  ],gold)
  const collar=([...aftTurn.slice(0,3)].reverse()).concat([aftSkin[aftSkin.length-2]])
  shell(casing,'回弯外缘压环',[...collar,[collar[3][0]-.6,157],[collar[0][0]+.6,157]],silver)
  bolts(casing,554,157,24,1.6,.95)
  sleeve(casing,'中心管接合圈',648,base,67.6,70,steel)
  shell(casing,'出口止口压环',[[643,70],[644,71.6],[649.5,71.6],[651,70]],silver)
  sleeve(casing,'分合面密封带',651.2,652.4,70,70.4,seal)

  let halfView=false
  function setSection(half:boolean){
    if(halfView===half)return
    halfView=half
    for(const s of sectional)s.object.geometry=half?s.half:s.full
    for(const mat of clipped){
      mat.clippingPlanes=half?[sectionPlane]:null
      mat.needsUpdate=true
    }
  }
  function setLayers(v:FrontLayers){
    nacelle.visible=v.nacelle
    fan.visible=v.fan??true
    stator.visible=v.stator??true
    motor.visible=v.motor??true
    compressor.visible=v.compressor??true
    casing.visible=v.compressorCase
  }
  return {group,setSection,setLayers}
}
