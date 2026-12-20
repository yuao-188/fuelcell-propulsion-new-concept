import * as T from 'three'
import {base,compressor as dims} from './design'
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

// x/r in mm. The inducer admits flow axially at x555 and the exducer
// discharges radially at r104. Both blade rows share the same meridian.
const hub=cubic([dims.eye,dims.rootD/2],[593,30],[610,53],[610,dims.bladeD/2])
const shroud=cubic([dims.eye,dims.eyeD/2],[574,82],[594,88],[594,dims.bladeD/2])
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
    if(parent===casing){
      const p=geom.getAttribute('position')
      // Seat each head against the turned joint, including circumferential curvature.
      for(let i=0;i<p.count;i++){
        const land=skinR(p.getX(i))+1.6
        p.setY(i,p.getY(i)-r+Math.sqrt(land*land-p.getZ(i)**2))
      }
      geom.computeVertexNormals()
    }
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

  // The static motor fairing tapers over 117 mm into the rotating eye.
  // A separate, constant-bore bearing sleeve sits entirely on the dry side.
  shell(casing,'电机后取气环道内壁',[
    ...arc([438,156],[479,156],[497,30],[553,30]),[554,30],[554,25],
    ...arc([553,25],[493,25],[475,151],[438,151])
  ],navy)
  shell(compressor,'增压电机座',[[438,9],[438,30],[442,30],[445,25],[445,9]],steel,false)
  sleeve(compressor,'高速电机前端盖',445,449,8.2,25,silver,false)
  sleeve(compressor,'压气机驱动电机',449,532,8.2,21.8,dark,false)
  sleeve(compressor,'电机定子绕组',451,530,21.8,22.4,gold,false)
  for(let i=0;i<13;i++)sleeve(compressor,'电机叠片',452+6*i,457+6*i,22.4,23,bronze,false)
  sleeve(compressor,'高速电机后端盖',532,537,8.2,24,silver,false)
  sleeve(compressor,'前轴承座',537,552,12.5,24.8,steel,false)
  sleeve(compressor,'前轴承内圈',537,552,8.1,12.5,silver,false)
  sleeve(compressor,'主轴隔套',552,555,8.1,14,gold,false)
  sleeve(compressor,'增压短轴',438.2,644,.001,8,wheel,false)

  shell(compressor,'离心叶轮轮毂与背盘',[
    [555,8.05],...bladeStations.map(hub),[613.25,104],[614,103.25],[614,79],
    ...arc([614,78],[614,54],[617,36],[617,23]),[617,8.05]
  ],steel,false)
  radial(compressor,'后弯主叶片 · 12 片',impellerBlade(false),wheel,12,0,false)
  radial(compressor,'短分流叶片 · 12 片',impellerBlade(true),wheel,12,.5,false)
  sleeve(compressor,'轮背压紧圈',617,621,8.05,16.2,wheel,false)
  sleeve(compressor,'轮背止动环',621,622.5,8.1,12.5,gold,false)

  // Separate the bypass-facing contour from the internal stream surfaces.
  // It is a local compressor cowl terminating on the first return bend.
  shell(casing,'环形进气唇口',[
    [385,178],[382,178.4],[380.5,179.5],[380,180.6],[380.75,181.9],
    [382,182.6],[386,182.9],[396,182],[396,178]
  ],silver)
  const seat=base+40
  const skinR=(x:number)=>{
    const t=(x-396)/(seat-396)
    return dims.lipR+(dims.seatR-dims.lipR)*t*t*(3-2*t)
  }
  const band=(x:number,b:number,offset=0)=>sample(Math.ceil(Math.abs(x-b)/2),t=>{
    const u=lerp(x,b,t)
    return [u,skinR(u)+offset] as P
  })
  // Same tangent on every outer panel, with recessed circumferential joints.
  function panel(name:string,a:number,b:number,mat:T.MeshStandardMaterial){
    shell(casing,name,[...band(a,b),...band(b,a,-2.5)],mat)
  }
  panel('环形进气道外罩',396,464,navy)
  panel('压气机前段机匣',464,614,gold)
  panel('压气机后段机匣',614,seat-16,gold)
  // Seat the rear panel on the return elbow rather than necking it down
  // to the reaction-gas pipe. The last part of the skin bears on the bend.
  const supportStart=seat-16
  // Share the elbow's angular stations to avoid a seam in section.
  const joint=sample(6,t=>[seat-40*Math.sin(t*6*Math.PI/50),115+45*Math.cos(t*6*Math.PI/50)] as P)
  shell(casing,'回流弯道外支承座',[
    ...band(supportStart,seat),...joint.slice(1),[supportStart,skinR(supportStart)-2.5]
  ],gold)
  function jointRing(x:number,width:number,mat:T.MeshStandardMaterial){
    const a=x-width/2,b=x+width/2
    shell(casing,'机匣环形止口',[...band(a,b),[b-.85,skinR(b-.85)+1.6],[a+.85,skinR(a+.85)+1.6]],mat)
  }
  jointRing(416,6,steel);jointRing(464,5,silver);jointRing(614,7,silver)
  jointRing(723,4,steel)
  bolts(casing,416,skinR(416)+1.6,24,1.6,.86)
  bolts(casing,614,skinR(614)+1.6,24,1.65,1)
  const support=sweptBlade(12,1,(u,t,side)=>{
    const r=156+t*22
    return at(400+u*18,r,side*2.1*Math.sqrt(u*(1-u))/r)
  })
  radial(casing,'环形取气唇固定支片',support,steel,8)
  const intake=cubic([422,178],[489,178],[496,82],[555,82])
  shell(casing,'压气机进气收敛壁',[
    [396,178],...sample(48,intake),[555,85],
    ...arc([555,85],[499,85],[492,177.4],[433,skinR(433)-2.5]).slice(1),
    ...band(433,396,-2.5).slice(1)
  ],navy)

  // The wheel eye and rear of the motor now share a long, unobstructed
  // inlet. The diffuser discharges to a circumferential collector.
  shell(casing,'叶顶机匣与无叶扩压器前壁',[
    ...sample(36,shroud),[594,105],[597,138],
    ...arc([597,138.1],[597,147.2],[604.8,154],[614,154]),
    ...arc([614,157],[603,157],[594,149],[594,138]),
    [591,104],...arc([591,103.9],[591,90],[572,85],[555,85])
  ],bronze)
  const back=cubic([614,145.5],[644,145.5],[663,56],[690,37])
  const outer=cubic([614,154],[650,154],[676,67.6],[710,67.6])
  shell(casing,'扩压器后壁和集气腔内锥',[
    [610,105],[606.5,138],
    ...arc([606.5,138.1],[606.5,142.2],[610,145.5],[614,145.5]),
    ...vaneStations.map(back).slice(1),
    ...arc([690,37],[705,26.45],[719,10],[719,.1]).slice(1),
    ...arc([715,.1],[715,9],[700,25],[687,34]),
    ...arc([687,34],[668,47],[661,23],[647,23]).slice(1),
    [642,23],[642,19],[627,19],
    ...arc([627,21],[627,53],[625,124],[616,141]),[611,141],[609,137.5],[613.5,105]
  ],dark)
  const vanes=sweptBlade(20,8,(u,h,side)=>{
    const t=.055+u*.57
    const [x0,r0]=back(t),[x1,r1]=outer(t)
    const theta=(7*(1-u)**2+side*1.7*Math.sqrt(u*(1-u)))/lerp(r0,r1,h)
    return at(lerp(x0,x1,h),lerp(r0,r1,h),theta)
  })
  radial(casing,'集气腔转向导叶',vanes,sky,16)
  sleeve(compressor,'后轴承内圈',622.5,644,8.1,12,wheel,false)
  sleeve(compressor,'后轴承外圈',622.5,642,12,19,steel,false)
  sleeve(compressor,'后轴承封盖',644,655,.001,12,dark,false)
  sleeve(compressor,'后轴承封严圈',624,626,19,19.8,gold,false)
  const dry=cubic([614,157],[652,157],[678,70],[710,70])
  shell(casing,'环形集气腔外壳',[
    ...vaneStations.map(outer),[718,67.6],[718,70],...sample(48,t=>dry(1-t))
  ],gold)
  sleeve(casing,'中心管接合圈',718,base,67.6,70,steel)
  shell(casing,'出口止口压环',[[713,70],[714,71.6],[719.5,71.6],[721,70]],silver)
  sleeve(casing,'分合面密封带',721.2,722.4,70,70.4,seal)
  // Load paths through the dry space; none of these webs enters the air path.
  shell(casing,'扩压器外支承圈',[[612,157],[612,skinR(612)-2.5],[616,skinR(616)-2.5],[616,157]],steel)
  shell(casing,'中心管后支承圈',[[715,71.6],[719.5,71.6],[726,skinR(726)-2.5],[722,skinR(722)-2.5]],steel)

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
