import * as T from 'three'
import {base,compressor as dims} from './design'
import {hollowHub} from './hollowHub'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'

type FrontLayers={
  nacelle:boolean, compressorCase:boolean,
  inlet?:boolean, adapter?:boolean, fan?:boolean, stator?:boolean, motor?:boolean, compressor?:boolean
}
type P=[number,number]
const tau=Math.PI*2
const sample=<A,>(n:number,f:(t:number)=>A)=>Array.from({length:n+1},(_,i)=>f(i/n))
const chord=(u:number)=>.5-.5*Math.cos(Math.PI*u)
function sharedStations(points:number[]){
  return points.concat([0,1]).sort((a,b)=>a-b).filter((v,i,a)=>i===0||v-a[i-1]>.00001)
}
const bladeStations=sharedStations([...sample(36,chord),...sample(36,s=>.365+.635*chord(s))])
const vaneStations=sharedStations([...sample(32,s=>s),...sample(24,s=>.055+.57*chord(s))])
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

// The rotor is overhung from its downstream electric drive. Keep the
// central intake clear right up to the nose of the wheel.
const E=dims.eye
const hub=cubic([E,dims.rootD/2],[E+20,11.8],[E+28,24],[E+28,dims.bladeD/2])
const shroud=cubic([E,dims.eyeD/2],[E+12,28],[E+20,33],[E+20,dims.bladeD/2])
function impellerBlade(splitter:boolean){
  return sweptBlade(36,12,(u,h,side)=>{
    const t=splitter ? .365+.635*u : u
    const [a,b]=hub(t),[c,d]=shroud(t)
    const x=lerp(a,c+.36*t,h),r=lerp(b,d-.36*(1-t),h)
    const sweep=-(.73*t+.33*t*t)+.39*h*(1-t)**2
    const thickness=(splitter ? .375 : .48)*(1-.35*h)*Math.sqrt(4*u*(1-u))*(1.34-.76*u)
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
  const compressor=layer('堆前离心压气机转子与驱动'),casing=layer('离心扩压器与集气壳')
  const adapter=layer('电机后过渡段'),inlet=layer('轴心进气道')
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
    if(id==='fan'||id==='motor-front-cap'||id==='motor-rear-cap'||id==='main-motor'||id.startsWith('outer-shell'))keep.push(obj)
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
  const cutHub=hollowHub(fan,motor,turned)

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
    if(parent===adapter){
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

  // Continue the hollow propulsion shaft with a stationary air tube.
  // The annular structure around it is dry. Both ends have closed bulkheads.
  const seat=base+40
  const skinR=(x:number)=>{
    const t=(x-438)/(seat-438)
    return 156+(dims.seatR-156)*t*t*(3-2*t)
  }
  const band=(x:number,b:number,offset=0)=>sample(Math.ceil(Math.abs(x-b)/2),t=>{
    const u=lerp(x,b,t)
    return [u,skinR(u)+offset] as P
  })
  function panel(name:string,a:number,b:number,mat:T.MeshStandardMaterial){
    shell(adapter,name,[...band(a,b),...band(b,a,-3)],mat)
  }
  function jointRing(x:number,width:number,mat:T.MeshStandardMaterial){
    const a=x-width/2,b=x+width/2
    shell(adapter,'机匣环形止口',[...band(a,b),[b-.85,skinR(b-.85)+1.6],[a+.85,skinR(a+.85)+1.6]],mat)
  }
  panel('电机后安装环',438,468,navy)
  panel('前承力筒',468,base-36,gold)
  panel('后安装环',base-36,seat-16,steel)
  const joint=sample(6,t=>[seat-40*Math.sin(t*6*Math.PI/50),115+45*Math.cos(t*6*Math.PI/50)] as P)
  shell(adapter,'回流弯道外支承座',[
    ...band(seat-16,seat),...joint.slice(1),[seat-16,skinR(seat-16)-3]
  ],steel)
  for(const x of [468,base-36]){
    jointRing(x,6,silver)
    bolts(adapter,x,skinR(x)+1.6,24,1.65,.9)
  }
  jointRing(448,3,steel);jointRing(base-7,3,silver)
  // Hollow centring cones carry the barrel. Their small ends seat on the
  // OD of the air tube. Leave all of the Ø64 passage clear.
  shell(adapter,'主电机后承力锥',[
    [438,36.5],[438,skinR(438)-3],[444,skinR(444)-3],
    ...arc([444,146],[444,109],[472,46],[496,42]),
    [502,42],[502,36],[491,36],
    ...arc([490,36],[464,42],[450,93],[441,127]),[441,36.5]
  ],navy)
  const tailCone=arc([base-116,43],[base-95,43],[base-52,152],[base-36,152])
  shell(adapter,'中心管锥形支承座',[
    [base-120,36],[base-120,43],...tailCone,[base-36,skinR(base-36)-3],
    [base-30,skinR(base-30)-3],[base-30,152],
    ...tailCone.slice(0,-1).reverse().map(([x,r]):P=>[x+6,r]),[base-110,36]
  ],steel)
  shell(adapter,'一级前端隔板',[
    [base-12,36],[base-12,44],[base-5,70],[base-5,skinR(base-5)-3],
    [base,skinR(base)-3],[base,36]
  ],navy)
  sleeve(inlet,'主电机轴心进气管',438,base,32,36,sky)
  for(const x of [449,511,base-133,base-38]){
    sleeve(inlet,'轴心管定位圈',x,x+6,36,38.7,silver)
    sleeve(inlet,'管口接合面',x+2.2,x+3.8,38.7,39,seal)
  }

  // Axial entry inside the first-stage buffer. The intake and diffuser
  // are separate from the cooling return, which is outside the Ø140 barrel.
  const nose=E-25
  shell(compressor,'叶轮前整流锥',[
    ...arc([nose,.05],[nose,5],[E-12,11.8],[E,11.8]),[E,.05]
  ],silver,false)
  shell(compressor,'离心叶轮轮毂与背盘',[
    [E,.05],...bladeStations.map(hub),[E+29.55,44],[E+30,43.55],[E+30,36],
    ...arc([E+30,35.9],[E+30,24],[E+31,15],[E+31,9]),
    [E+31,4],[E+16,4],[E+16,.05]
  ],steel,false)
  radial(compressor,'后弯主叶片 · 12 片',impellerBlade(false),wheel,12,0,false)
  radial(compressor,'短分流叶片 · 12 片',impellerBlade(true),wheel,12,.5,false)
  sleeve(compressor,'压气机短轴',E+16,E+64.6,.05,4,wheel,false)
  sleeve(compressor,'叶轮锁紧圈',E+31,E+32.05,4,8.9,bronze,false)
  // Compact high-speed drive housed in the stationary diffuser centrebody.
  sleeve(compressor,'前端轴承',E+32.2,E+37,4.04,8.1,silver,false)
  sleeve(compressor,'驱动电机转子',E+37,E+59,4,7.3,steel,false)
  sleeve(compressor,'电机定子',E+37,E+59,7.65,9.4,dark,false)
  sleeve(compressor,'定子绕组',E+37.6,E+58.4,9.4,9.8,gold,false)
  for(let j=0;j<9;j++)sleeve(compressor,'电机铜绕组',E+38+j*2.25,E+39.6+j*2.25,9.8,10.25,bronze,false)
  sleeve(compressor,'后端轴承',E+59,E+65,4.04,8.1,silver,false)
  sleeve(compressor,'后轴承座',E+59,E+65,8.1,10.25,navy,false)
  sleeve(compressor,'前轴承座',E+32.2,E+37,8.1,10.25,navy,false)
  sleeve(compressor,'电机后端盖',E+65,E+66.5,.05,10.25,steel,false)

  const D=E+30
  const intake=cubic([E-37,32],[E-21,32],[E-17,28],[E,28])
  shell(casing,'叶轮轴向进气段',[
    [base,32],...sample(28,intake),[E,30.6],
    ...arc([E,30.6],[E-17,30.6],[E-20,36],[E-37,36]).slice(1),[base,36]
  ],sky)
  sleeve(casing,'进气定位环',base+5,base+9,36,37.5,silver)
  shell(casing,'叶顶机匣与径向扩压器前壁',[
    ...sample(36,shroud),[E+20,44.5],[E+21.2,56],
    ...arc([E+21.2,56.05],[E+21.2,60.8],[D-4.5,64],[D,64]),
    ...arc([D,66.3],[D-6.1,66.3],[E+18.9,61.9],[E+18.9,56]),
    [E+17.6,44],...arc([E+17.6,43.94],[E+17.6,35],[E+11,30.6],[E,30.6])
  ],bronze)
  // The full OD is Ø132.6, except for a locating band fitted inside Ø135.2.
  const back=cubic([D,58],[D+18,58],[D+32,15],[D+42,11])
  const outer=cubic([D,64],[D+22,64],[D+43,14],[dims.exit,14])
  const outerDry=cubic([D,66.3],[D+24,66.3],[D+44,18],[dims.exit,18])
  shell(casing,'扩压器后壁与电机座',[
    [E+28,44.5],[E+26.8,56],
    ...arc([E+26.8,56.05],[E+26.8,57.4],[D-1.4,58],[D,58]),
    ...vaneStations.map(back).slice(1),
    ...arc([D+42,11],[D+48,8.6],[D+54,3.6],[D+54,.05]).slice(1),
    [D+50,.05],[D+42,8],[D+38,10.25],[E+32.2,10.25],
    [E+32.2,14],[E+31.2,32],[E+30.7,44.5]
  ],dark)
  const vanes=sweptBlade(24,10,(u,h,side)=>{
    const t=.055+u*.57
    const [x0,r0]=back(t),[x1,r1]=outer(t)
    const theta=(4.1*(1-u)**2+side*.94*Math.sqrt(u*(1-u)))/lerp(r0,r1,h)
    return at(lerp(x0,x1,h),lerp(r0,r1,h),theta)
  })
  radial(casing,'集气腔转向导叶',vanes,sky,16)
  shell(casing,'环形集气腔与阴极出口',[
    ...vaneStations.map(outer),...sample(48,t=>outerDry(1-t))
  ],gold)
  const seatRear=outerDry(2/48)
  shell(casing,'压气机后定位座',[[D,66.3],[D,67.6],[seatRear[0],67.6],seatRear,outerDry(1/48)],silver)
  sleeve(casing,'进气道前支承环',base+12,base+15,36,67.6,navy)
  sleeve(casing,'进气道前支承缘',base+9,base+12,36,40,steel)

  // Front retainer and double-lip outlet union, both outside the air path.
  const head=new T.CylinderGeometry(2.03,2.28,1.8,6)
  head.rotateZ(Math.PI/2).translate(base+10.7,56,0)
  radial(casing,'前支承环紧固件',head,silver,12)
  const washer=new T.CylinderGeometry(3.25,3.25,.4,24)
  washer.rotateZ(Math.PI/2).translate(base+11.8,56,0)
  radial(casing,'支承环垫片',washer,steel,12)
  const U=dims.exit
  shell(casing,'出口卡箍前缘',[
    outerDry(46/48),outerDry(47/48),[U,18],[U,20.6],[U-2.5,20.6]
  ],silver)
  sleeve(casing,'接头密封圈',U,U+1.2,18,20.1,seal)
  shell(casing,'阴极接头锁圈',[
    [U+1.2,18],[U+1.2,20.6],[U+4.5,20.6],[U+5.4,19.2],[U+5.4,18]
  ],steel)

  let halfView=false
  function setSection(half:boolean){
    if(halfView===half)return
    halfView=half
    cutHub(half)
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
    inlet.visible=v.inlet??true
    adapter.visible=v.adapter??true
  }
  return {group,setSection,setLayers}
}
