import {fanHardware} from './hardware'
import * as T from 'three'
import {base,drive,compressor as dims} from './design'
import {solidHub} from './hollowHub'
import {capScrew} from './fastener'
import {createDrive} from './motor'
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
const hub=cubic([E,dims.rootD/2],[E+26,15],[E+41,33],[E+41,dims.bladeD/2])
const shroud=cubic([E,dims.eyeD/2],[E+18,35],[E+30,45],[E+30,dims.bladeD/2])
function impellerBlade(splitter:boolean){
  return sweptBlade(36,12,(u,h,side)=>{
    const t=splitter ? .365+.635*u : u
    const [a,b]=hub(t),[c,d]=shroud(t)
    const x=lerp(a,c+.52*t,h),r=lerp(b,d-.52*(1-t),h)
    const sweep=-(.73*t+.33*t*t)+.39*h*(1-t)**2
    const thickness=(splitter ? .52 : .66)*(1-.35*h)*Math.sqrt(4*u*(1-u))*(1.34-.76*u)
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
  const adapter=layer('电机后法兰'),inlet=layer('电机后集气腔')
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
    if(id==='fan'||id.startsWith('outer-shell'))keep.push(obj)
    else obj.geometry.dispose()
  })
  for(const obj of keep){
    const id=obj.userData.id||obj.name
    const target=id.startsWith('outer-shell')?nacelle:fan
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
  const mount=new T.Group()
  mount.name='主电机外部安装机匣'
  motor.add(mount)
  const cutHub=solidHub(fan,mount,turned)
  const cutDrive=createDrive(motor,turned)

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
        const u=(p.getX(i)-x+2.25)/4.5
        const land=lerp(skinR(x-2.25),skinR(x+2.25),u)+1.6
        p.setY(i,p.getY(i)-r+Math.sqrt(land*land-p.getZ(i)**2))
      }
      geom.computeVertexNormals()
    }
    radial(parent,'径向六角紧固件',geom,silver,n,0)
  }

  const fastener=metal('#ffffff','machined-fastener')
  fastener.vertexColors=true
  function fix(parent:T.Group,label:string,x:number,r:number,n:number,size:number,h:number,axis=0,phase=.5){
    const g=capScrew(size,h,axis?0:r)
    if(axis)g.rotateZ(-axis*Math.PI/2)
    g.translate(x,r,0)
    radial(parent,label,g,fastener,n,phase)
  }
  // A replaceable clamping strip bears on the barrel, with separate dark
  // bedding and lightly chamfered edges. The washer follows its curvature.
  function retainer(parent:T.Group,label:string,x:number,r:number,w:number,rise:number,n:number,size:number,mat=steel){
    const a=x-w/2,b=x+w/2
    sleeve(parent,label+'隔垫',a-.55,b+.55,r,r+.42,seal)
    shell(parent,label,[[a,r+.42],[a+.85,r+rise],[b-.85,r+rise],[b,r+.42]],mat)
    fix(parent,label+'沉座螺钉',x,r+rise,n,size,size*.56)
  }
  // Reuse the 24 bores in the GLB flange. The rear bolt circle is Ø1253.3.
  fix(nacelle,'短涵道后法兰螺栓',380,626.65,24,6.2,5.6,1)
  const skin=612.13379
  retainer(nacelle,'进气口唇圈压条',14.5,skin,12,1.6,48,4.6,silver)
  retainer(nacelle,'静叶前支座外箍',237,skin,13,2.6,30,4.9)
  retainer(nacelle,'静叶后支座外箍',282,skin,13,2.6,30,4.9)
  // Port covers on the two existing machined flats, at ±80 degrees.
  for(const a of [-80,80]){
    const group=new T.Group()
    group.rotation.x=a*Math.PI/180
    group.name='短涵道侧检修盖'
    nacelle.add(group)
    const plate=(length:number,width:number,radius:number,depth:number,y:number,m:T.MeshStandardMaterial)=>{
      const x=325-length/2,b=x+length,z=-width/2,c=width/2,r=radius
      const shape=new T.Shape()
      shape.moveTo(x+r,z);shape.lineTo(b-r,z);shape.quadraticCurveTo(b,z,b,z+r)
      shape.lineTo(b,c-r);shape.quadraticCurveTo(b,c,b-r,c)
      shape.lineTo(x+r,c);shape.quadraticCurveTo(x,c,x,c-r)
      shape.lineTo(x,z+r);shape.quadraticCurveTo(x,z,x+r,z)
      shape.closePath()
      const g=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:5})
      g.rotateX(-Math.PI/2)
      const p=g.getAttribute('position')
      for(let j=0;j<p.count;j++)p.setY(j,p.getY(j)+Math.sqrt(y*y-p.getZ(j)**2))
      g.computeVertexNormals()
      const mat=m.clone();clipped.add(mat)
      part(group,group.name,g,mat)
    }
    plate(58,94,8,.7,skin,seal)
    plate(55,91,7,1.6,skin+.7,silver)
    for(const x of [304,346])for(const z of [-37,0,37]){
      const g=capScrew(3.9,1.6,skin+2.3).translate(x,skin+2.3,0).rotateX(Math.asin(z/(skin+2.3)))
      const m=fastener.clone();clipped.add(m)
      part(group,'检修盖紧固件',g,m)
    }
  }
  fix(motor,'风扇联轴盘螺栓',218,44,10,4.1,3.3,1)
  fix(motor,'前端盖锁紧螺钉',drive.front-1.3,133.5,18,5.3,4.2,-1)
  fix(motor,'后端盖锁紧螺钉',drive.rear+1.3,133.5,18,5.3,4.2,1)

  // Lock the two accessible cylindrical shoulders to the mounting rings.
  for(const [a,b] of [[305,310],[358,363]]){
    shell(mount,'筒体端肩密封圈',[[a,144],[a,145.25],[b,145.25],[b,144]],seal)
    shell(mount,'筒体止动环',[[a+.75,145.25],[a+1.25,146.1],[b-1.25,146.1],[b-.75,145.25]],steel)
  }
  fix(mount,'电机后盖径向定位螺钉',403.5,156,18,3.65,1.7)
  // Front ventilation windows immediately behind the fan feed the end bell.
  sleeve(mount,'前机匣与静叶根座',232,264,151,156,navy)
  shell(mount,'静叶根部固定机匣',[[264,151],[264,156],[287,156],
    ...arc([289,156],[298,156],[296,146],[305,146]),[305,144],[296,144],[287,151]],navy)
  shell(mount,'电机后机匣',[[363,144], ...arc([363,146],[375,146],[373,156],[385,156]),
     [438,156],[438,151],[385,151],[374,144]],navy)
  shell(stator,'静叶内座圈',[[231,156],[233,159],[287,159],[289,156]],steel)
  shell(stator,'静叶外座圈',[[230,604.875],[233,600.35],[287,600.35],[290,604.875]],steel)
  radial(stator,'出口整流静叶 · 30 片',exitGuideVane(),silver,30)
  bolts(stator,239,159,30,2,1.1)
  bolts(stator,281,159,30,2,1.1)
  // The rear plenum has a raised outer land and a smaller locator at its
  // shoulder. No fastener reaches into the compressor air passage.
  shell(adapter,'电机后法兰内座',[[438,97],[435,100],[435,124],[438,127]],steel)
  fix(adapter,'后法兰内侧锁紧件',435,112,16,5.2,3.7,-1)
  shell(adapter,'集气腔支座止口',[[438,52],[436,54],[436,66],[438,68]],silver)
  fix(adapter,'集气腔座紧固件',436,60,12,3.5,2.8,-1)
  retainer(mount,'电机后法兰定位箍',428.5,156,12,2.6,24,4.3)
  sleeve(adapter,'安装法兰外侧密封带',437,438,156,156.55,seal)

  // Common end flange. The forward face of the first return bend sits directly
  // behind the ventilated motor. The central flange locates the collector.
  const seat=base+40
  const skinR=(x:number)=>{
    const t=(x-438)/(seat-438)
    return 156+(dims.seatR-156)*t*t*(3-2*t)
  }
  const band=(a:number,b:number)=>sample(Math.ceil(b-a),t=>{
    const x=lerp(a,b,t)
    return [x,skinR(x)] as P
  })
  const joint=sample(25,j=>[seat-40*Math.sin(j*Math.PI/2),127+33*Math.cos(j*Math.PI/2)] as P)
  shell(adapter,'电机后端与一级取气段共用法兰',[
    [438,51],...band(438,seat),...joint.slice(1),[base,51]
  ],navy)
  const seam=base+3
  shell(adapter,'后法兰压紧环',[
    ...band(seam-3,seam+3),[seam+2.25,skinR(seam+2.25)+1.6],
    [seam-2.25,skinR(seam-2.25)+1.6]
  ],silver)
  bolts(adapter,seam,skinR(seam)+1.6,24,1.65,.9)
  // The cap slots discharge into one annular collector. Its two walls
  // terminate on the annular shoulder and the compressor eye respectively.
  const A=drive.rear,B=base+6
  const outletWall=cubic([A,drive.slotHi],[A+17,drive.slotHi],[B-15,32],[B,32])
  const backWall=cubic([A,drive.slotHi+4],[A+17,drive.slotHi+4],[B-15,36],[B,36])
  const backProfile=sample(60,backWall)
  const sector=(x:number):P=>{
    const j=backProfile.findIndex(p=>p[0]>=x)
    const [x0,r0]=backProfile[j-1],[x1,r1]=backProfile[j]
    return [x,lerp(r0,r1,(x-x0)/(x1-x0))]
  }
  const rearSkin=[...backProfile.filter(p=>p[0]<438),sector(438),
    ...backProfile.filter(p=>p[0]>438&&p[0]<base),sector(base),...backProfile.filter(p=>p[0]>base)]
  shell(inlet,'端盖环形集气腔',[...sample(60,outletWall),...rearSkin.slice().reverse()],sky)
  shell(inlet,'集气腔后固定座',[
    ...rearSkin.filter(p=>p[0]>=438&&p[0]<=base),[base,51],[438,51]
  ],steel)
  sleeve(inlet,'集气腔定位缘',A,A+2,drive.slotHi+4,77,steel)
  fix(inlet,'集气腔座锁紧螺钉',A+2,71,12,3.65,2.85,1)
  shell(inlet,'轴承座尾部整流锥',[
    [A,0],[A,drive.slotLo],...arc([A,drive.slotLo],[A+11,drive.slotLo],[B-10,10],[B-10,0]).slice(1)
  ],dark)

  // Overhung wheel driven from the stationary rear cone.
  const nose=E-30
  shell(compressor,'叶轮前整流锥',[
    ...arc([nose,.05],[nose,6.5],[E-15,15],[E,15]),[E,.05]
  ],silver,false)
  shell(compressor,'离心叶轮轮毂与背盘',[
    [E,.05],...bladeStations.map(hub),[E+43.35,66],[E+44,65.35],[E+44,54],
    ...arc([E+44,53.9],[E+44,36],[E+45,22],[E+45,13]),
    [E+45,6],[E+22,6],[E+22,.05]
  ],steel,false)
  radial(compressor,'后弯主叶片 · 12 片',impellerBlade(false),wheel,12,0,false)
  radial(compressor,'短分流叶片 · 12 片',impellerBlade(true),wheel,12,.5,false)
  sleeve(compressor,'压气机短轴',E+22,E+94.5,.05,6,wheel,false)
  sleeve(compressor,'叶轮锁紧圈',E+45,E+46.8,6,12.9,bronze,false)
  sleeve(compressor,'前端轴承',E+47,E+54,6.04,11.8,silver,false)
  sleeve(compressor,'驱动电机转子',E+54,E+87,6,10.6,steel,false)
  sleeve(compressor,'电机定子',E+54,E+87,11.1,13.7,dark,false)
  sleeve(compressor,'定子绕组',E+54.6,E+86.4,13.7,14.3,gold,false)
  for(let j=0;j<10;j++)sleeve(compressor,'电机铜绕组',E+55+j*3.15,E+57.55+j*3.15,14.3,15,bronze,false)
  sleeve(compressor,'后端轴承',E+87,E+95,6.04,11.8,silver,false)
  sleeve(compressor,'后轴承座',E+87,E+95,11.8,15,navy,false)
  sleeve(compressor,'前轴承座',E+47,E+54,11.8,15,navy,false)
  sleeve(compressor,'电机后端盖',E+95,E+97,.05,15,steel,false)

  const D=E+44
  const intake=cubic([E-28,32],[E-16,32],[E-12,35],[E,35])
  shell(casing,'叶轮轴向进气段',[
    [base+6,32],...sample(28,intake),[E,38.2],
    ...arc([E,38.2],[E-12,38.2],[E-16,36],[E-28,36]).slice(1),[base+6,36]
  ],sky)
  shell(casing,'叶顶机匣与径向扩压器前壁',[
    ...sample(36,shroud),[E+30,66.5],[E+32,78],
    ...arc([E+32,78.05],[E+32,83.5],[D-6.5,88],[D,88]),
    ...arc([D,90.4],[D-7.5,90.4],[E+28,85.6],[E+28,78]),
    [E+27,66],...arc([E+27,65.94],[E+27,46],[E+17,38.2],[E,38.2])
  ],bronze)
  // The guide vanes and the two collector skins share their sample stations.
  const back=cubic([D,82],[D+23,82],[D+43,20],[D+58,15.7])
  const outer=cubic([D,88],[D+31,88],[D+56,14],[dims.exit,14])
  const outerDry=cubic([D,90.4],[D+33,90.4],[D+57,18],[dims.exit,18])
  shell(casing,'扩压器后壁与电机座',[
    [E+41,66.5],[E+40,78],
    ...arc([E+40,78.05],[E+40,80.3],[D-2.3,82],[D,82]),
    ...vaneStations.map(back).slice(1),
    ...arc([D+58,15.7],[D+67,13.12],[D+73,5],[D+73,.05]).slice(1),
    [D+67,.05],[D+59,10.5],[D+54,15],[E+47,15],
    [E+47,20],[E+46,48],[E+45,66.5]
  ],dark)
  const vanes=sweptBlade(24,10,(u,h,side)=>{
    const t=.055+u*.57
    const [x0,r0]=back(t),[x1,r1]=outer(t)
    const theta=(5.8*(1-u)**2+side*1.29*Math.sqrt(u*(1-u)))/lerp(r0,r1,h)
    return at(lerp(x0,x1,h),lerp(r0,r1,h),theta)
  })
  radial(casing,'集气腔转向导叶',vanes,sky,16)
  shell(casing,'环形集气腔与阴极出口',[
    ...vaneStations.map(outer),...sample(48,t=>outerDry(1-t))
  ],gold)
  const seatRear=outerDry(2/48)
  shell(casing,'压气机后定位座',[[D,90.4],[D,dims.sleeveRi],[seatRear[0],dims.sleeveRi],seatRear,outerDry(1/48)],silver)
  sleeve(casing,'进气道前支承环',base+8,base+11,36,dims.sleeveRi,navy)
  sleeve(casing,'进气道前支承缘',base+6,base+8,36,40,steel)

  // Front retainer and double-lip outlet union, both outside the air path.
  fix(casing,'前支承环紧固件',base+8,78,12,4.2,3.3,-1)
  // The two-piece inlet union follows the original shroud profile exactly.
  const noseLip=sample(28,cubic([E,38.2],[E-12,38.2],[E-16,36],[E-28,36]))
  const tipLip=sample(22,cubic([E+27,65.94],[E+27,46],[E+17,38.2],[E,38.2])).reverse()
  shell(casing,'叶轮进气道压圈',[
    [noseLip[3][0]+.75,40.5],[E,40.5],...noseLip.slice(0,4)
  ],silver)
  shell(casing,'进气道定位凸缘',[
    [tipLip[2][0]-.7,40.5],[E,40.5],...tipLip.slice(0,3)
  ],steel)
  fix(casing,'进气道与支承环连结螺钉',base+11,49,12,3.3,2.45,1)
  const U=dims.exit
  shell(casing,'出口卡箍前缘',[
    outerDry(46/48),outerDry(47/48),[U,18],[U,20.6],[U-2.5,20.6]
  ],silver)
  sleeve(casing,'接头密封圈',U,U+1.2,18,20.1,seal)
  shell(casing,'阴极接头锁圈',[
    [U+1.2,18],[U+1.2,20.6],[U+4.5,20.6],[U+5.4,19.2],[U+5.4,18]
  ],steel)

  const hardware=fanHardware(false),sectionHardware=fanHardware(true)
  sectionHardware.visible=false
  nacelle.add(hardware,sectionHardware)
  let halfView=false
  function setSection(half:boolean){
    if(halfView===half)return
    halfView=half
    hardware.visible=!half;sectionHardware.visible=half
    cutHub(half)
    cutDrive(half)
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
