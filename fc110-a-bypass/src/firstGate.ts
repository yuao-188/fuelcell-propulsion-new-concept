import * as T from 'three'
import {splitter,stages,wrap} from './design'

// One contact station on the 1.875 mm meridional grid of the fixed gold foil.
// Each shoe moves out along a radial slide. Its scarf-edged back runs over
// a trailing leaf that ends at the original diffuser, behind the foil tip.
export const firstSeat=39.375
const d=stages[1],heel=d.throat+6,root=splitter.skinR
const PI=Math.PI,pitch=PI/12
const clip=(t:number)=>Math.max(0,Math.min(1,t))
const ease=(t:number)=>{t=clip(t);return t*t*(3-2*t)}
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const t0=ease(firstSeat/d.foilLength)
const r0=mix(stages[0].ro+wrap/2,164,t0)-mix(wrap/2,.39,t0)
const relief=8*ease((firstSeat-7)/(d.foilLength-7))
const lift=(p:number)=>(r0-root)*clip(p/100)
const fixed=(x:number)=>mix(root,d.frontRi+1.2,ease((x-d.throat)/(d.mixed+d.diffuser-d.throat)))+
 d.slope*(d.pack-x)*(1-ease((d.pack-x)/7))
const thickness=(x:number)=>2-.8*ease((x-d.mixed)/d.diffuser)
export function firstWall(x:number,percent:number,w=0){
 if(x<firstSeat)return root
 if(x>=heel)return fixed(x)
 const u=(x-firstSeat)/(heel-firstSeat)
 // At the stop the leading edge seats against the actual foil underside
 // at all 24 peaks and valleys. Both sides use identical azimuth samples.
 return fixed(x)+(r0+relief*w-root)*clip(percent/100)*(1-u)
}

const steel='#647f91',nickel='#cfdee5',bronze='#d39b53',blue='#264660',dark='#173044'
type Point=[number,number]
const axialRadius=88.5,rodLength=44,shoeX=45,shoeR=99.8
const bottom=shoeR-3.8
const samples=(a:number,b:number,n:number)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n))
const basis=new T.Matrix4().makeBasis(new T.Vector3(0,0,1),new T.Vector3(1,0,0),new T.Vector3(0,1,0))
function material(color:string,vertexColors=false){
 const m=new T.MeshStandardMaterial({color,metalness:.62,roughness:.31,side:T.DoubleSide,vertexColors})
 m.userData.keepColor=true
 return m
}

// Variable annular panel. Use separate skins and edge faces so the cut is
// flat-lit in section, including along the telescoping radial guide.
function panel(parent:T.Group,count:number,n:number){
 const pos:number[]=[],rgb:number[]=[],idx:number[]=[]
 const vertices:{x:number,r:number,dy:number,c:number,s:number}[]=[]
 function patch(rows:number,cols:number,at:(u:number,v:number)=>[number,number,number,number],color:string,flip=false){
   const offset=vertices.length,col=new T.Color(color)
   for(let j=0;j<=rows;j++)for(let k=0;k<=cols;k++){
     const [x,r,dy,t]=at(j/rows,k/cols)
     vertices.push({x,r,dy,c:Math.cos(t),s:Math.sin(t)})
     pos.push(0,0,0);rgb.push(col.r,col.g,col.b)
     if(!j||!k)continue
     const h=offset+(cols+1)*j+k
     if(flip)idx.push(h-cols-2,h-1,h,h-cols-2,h,h-cols-1)
     else idx.push(h-cols-2,h-cols-1,h,h-cols-2,h,h-1)
   }
 }
 // The dry skirt extends down behind the lip. Its bottom follows the
 // radial pickup pin, while the crown conforms to the lobed contact line.
 const at=(u:number,v:number,wall:number,skirt=false):[number,number,number,number]=>{
   const theta=(v-.5)*pitch,w=Math.sin(2*PI*v)
   const x=mix(firstSeat+1.75*wall,heel,skirt?0:u)
   const base=firstWall(x,0,w)-2*wall
   const dr=firstWall(x,100,w)-firstWall(x,0,w)
   return [x,skirt?mix(bottom,base,u):base,skirt?mix(lift(100),dr,u):dr,theta]
 }
 for(const skirt of [false,true]){
   const rows=skirt?1:22
   for(const k of [0,1]){
     patch(rows,n,(u,v)=>at(u,v,k,skirt),skirt?steel:'#39808f',!!k)
     patch(rows,1,(u,v)=>at(u,k,v,skirt),'#afe1df',!k)
   }
   patch(1,n,(u,v)=>at(skirt?0:1,v,u,skirt),steel,skirt)
 }
 const g=new T.BufferGeometry(),points=new T.Float32BufferAttribute(pos,3)
 g.setAttribute('position',points);g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.setIndex(idx)
 const mesh=new T.InstancedMesh(g,material('#ffffff',true),count)
 mesh.frustumCulled=false;mesh.name='一级出口 · 径向外扩封口瓣与滑裙'
 const m=new T.Matrix4()
 for(let i=0;i<count;i++)mesh.setMatrixAt(i,m.makeRotationX(-(i+.5)*pitch))
 parent.add(mesh)
 return (p:number)=>{
   vertices.forEach(({x,r,dy,c,s},k)=>{
     const y=r+dy*clip(p/100)
     points.setXYZ(k,x,y*c,y*s)
   })
   points.needsUpdate=true;g.computeVertexNormals()
 }
}

// Rigid hardware subassemblies share a vertex-coloured draw call.
function batch(){
 const pos:number[]=[],normal:number[]=[],rgb:number[]=[]
 const add=(geo:T.BufferGeometry,color:string,x=0,y=0,z=0)=>{
   geo.translate(x,y,z)
   const g=geo.index?geo.toNonIndexed():geo,c=new T.Color(color)
   const {position:p,normal:n}=g.attributes
   for(let j=0;j<p.count;j++){
     pos.push(p.getX(j),p.getY(j),p.getZ(j));normal.push(n.getX(j),n.getY(j),n.getZ(j));rgb.push(c.r,c.g,c.b)
   }
   g.dispose();geo.dispose()
 }
 function bolt(x:number,y:number,r:number,width:number,c:string,n=18,z=0){
   add(new T.CylinderGeometry(r,r,width,n).rotateX(PI/2),c,x,y,z)
 }
 function shaft(a:number,b:number,r:number,c:string,n=20){
   add(new T.CylinderGeometry(r,r,b-a,n).rotateZ(-PI/2),c,(a+b)/2)
 }
 function plate(path:Point[],z:number,depth:number,color:string,bores:Point[]=[]){
   const shape=new T.Shape(path.map(([x,y])=>new T.Vector2(x,y)))
   for(const [x,y] of bores){
     const hole=new T.Path();hole.absarc(x,y,.95,0,PI*2,true);shape.holes.push(hole)
   }
   add(new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false}),color,0,0,z-depth/2)
 }
 function finish(){
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
   g.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
   g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
   return g
 }
 return {bolt,shaft,plate,finish}
}
const ear=(x:number,sign:number):Point[]=>samples(-PI/2,PI/2,18).map(a=>[x+sign*2.15*Math.cos(a),2.15*Math.sin(a)])
function fork(shoe:boolean){
 const h=batch(),s=shoe?1:-1
 const side=shoe?firstSeat+1.75-shoeX:2.65
 h.bolt(0,0,.92,5.26,nickel)
 for(const z of [-1,1]){
   h.plate([[side,-2.68],...ear(0,s),[side,2.68]],1.85*z,1.16,steel,[[0,0]])
   h.bolt(0,0,1.48,.32,bronze,20,2.59*z);h.bolt(0,0,.95,.33,nickel,6,2.915*z)
   h.bolt(0,0,.51,.03,dark,6,3.095*z)
 }
 return h.finish()
}
function rod(){
 const h=batch(),L=rodLength
 h.plate([...ear(0,-1),[4.2,1.19],[L-4.2,1.19],...ear(L,1).reverse(),[L-4.2,-1.19],[4.2,-1.19]],0,2.14,nickel,[[0,0],[L,0]])
 for(const z of [-1,1]){
   h.plate([[6,-.68],[L-6,-.68],[L-5,0],[L-6,.68],[6,.68],[5,0]],1.1*z,.06,steel)
   h.plate([[9,-.36],[L-9,-.36],[L-8,0],[L-9,.36],[9,.36],[8,0]],1.16*z,.06,blue)
 }
 return h.finish()
}
function motor(){
 const h=batch(),R=axialRadius
 for(const [a,b,r,c,n] of [[95,95.9,2.24,steel,24],[95.9,96.9,2.78,bronze,8],
  [96.9,97.65,2.59,dark,24],[97.65,98.6,3.7,nickel,24],[98.6,103,3.56,steel,24],
  [103,103.6,3.88,nickel,24],[103.6,109.6,3.45,blue,24],[109.6,110.4,3.84,steel,24],
  [110.4,111.2,3.32,nickel,24],[111.2,111.9,2.52,dark,24],[111.9,112.5,1.83,bronze,6]] as const)h.shaft(a,b,r,c,n)
 const roof=(x:number)=>fixed(x)-thickness(x)-R
 const top=samples(96.6,102.8,8).map((x):Point=>[x,roof(x)-.06])
 h.plate([...top,[102.8,roof(102.8)-1.3],[96.6,roof(96.6)-1.3]],0,6.46,steel)
 h.plate([[97.65,roof(97.65)-1.3],[102.2,roof(102.2)-1.3],[102.6,3.56],[99,3.56]],0,2.13,nickel)
 for(const s of [-1,1]){
   h.bolt(100.75,5.5,1.05,.25,steel,18,s*1.18)
   h.bolt(100.75,5.5,.73,.26,bronze,6,s*1.42)
 }
 return h.finish()
}

export function installFirstGate(duct:T.Group,half:boolean,sector:boolean){
 const count=sector?1:half?12:24,n=sector?48:20,span=count*pitch
 function ring(name:string,path:Point[],color:string){
   const g=new T.Group(),mat=material(color)
   const pts=path.map(([x,y])=>new T.Vector2(y,x))
   g.add(new T.Mesh(new T.LatheGeometry([...pts,pts[0]],count*n,2*PI-span,span).applyMatrix4(basis),mat))
   if(half||sector){
     const face=new T.ShapeGeometry(new T.Shape(path.map(([x,y])=>new T.Vector2(x,y))))
     const cap=new T.Mesh(face,material('#bfd4db'));g.add(cap)
     const end=cap.clone();end.rotation.x=-span;g.add(end)
   }
   g.name=name;duct.add(g);return g
 }
 const u=samples(heel,d.pack-22,48).concat(samples(d.pack-22,d.pack-7,4).slice(1),samples(d.pack-7,d.pack,15).slice(1))
 ring('二级热侧扩压内壁',[
    ...u.map((x):Point=>[x,fixed(x)]),...u.reverse().map((x):Point=>[x,fixed(x)-thickness(x)])],'#456679')
 ring('一级径向密封导轨',[[firstSeat,137],[firstSeat,116],[firstSeat-1.3,117],[firstSeat-1.3,137]],steel)
 ring('一级滑环导带',[[firstSeat-1.3,120],[firstSeat-1.3,123],[firstSeat-1.6,122.5],[firstSeat-1.6,120.5]],bronze)
 const R=axialRadius
 const unison=ring('一级外扩驱动同步环',[[2.65,R-2.7],[2.65,R+2.7],[3.21,R+2.85],
   [4.68,R+2.85],[5.25,R+2.4],[5.25,R-2.4],[4.68,R-2.85],[3.21,R-2.85]],steel)
 const move=panel(duct,count,n)
 const hardware=material('#ffffff',true),frame=new T.Matrix4(),mat=new T.Matrix4(),scale=new T.Matrix4()
 function instances(geo:T.BufferGeometry,name:string,step=1){
   const mesh=new T.InstancedMesh(geo,hardware,Math.ceil(count/step))
   mesh.name=name;mesh.frustumCulled=false;duct.add(mesh)
   return (x:number,r:number,angle=0,length=1)=>{
     mat.makeRotationZ(angle).multiply(scale.makeScale(length,1,1)).setPosition(x,r,0)
     for(let j=0;j<mesh.count;j++)mesh.setMatrixAt(j,frame.makeRotationX(-pitch*(j*step+.5)).multiply(mat))
     mesh.instanceMatrix.needsUpdate=true
   }
 }
 const liftPin=instances(fork(true),'外扩瓣固定耳座')
 const slidePin=instances(fork(false),'同步环双耳与销轴')
 const link=instances(rod(),'一级外扩联动杆 · 44 mm')
 const ram=batch(),piston=batch()
 ram.shaft(0,1,1.46,steel);piston.shaft(0,1,1.01,nickel)
 const ramA=instances(ram.finish(),'外扩作动器伸缩套筒',8)
 const ramB=instances(piston.finish(),'外扩作动器推杆',8)
 instances(motor(),'一级驱动电机与后吊架',8)(0,R)
 // A fixed-length link connects each radial slipper to a common axial ring.
 // Three motors, 120° apart, drive the ring from the diffuser's dry side.
 let previous=-1
 function setOpening(percent:number){
   if(percent===previous)return
   const y=shoeR+lift(percent)
   const x=shoeX+Math.sqrt(rodLength**2-(y-R)**2)
   move(percent);liftPin(shoeX,y);slidePin(x,R)
   link(shoeX,y,Math.atan2(R-y,x-shoeX))
   unison.position.x=x
   const a=x+5.25,b=(95+a)*.5
   ramA(b,R,0,95-b);ramB(a,R,0,b-a)
   previous=percent
 }
 setOpening(0)
 return setOpening
}
