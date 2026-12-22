import * as T from 'three'
import {splitter,stages} from './design'

// The 24 shoes share a smooth meridional outline and pivot at the back.
// Their free noses move clear of the fixed splitter and the gold foil.
// Break the skin directly above the start of the return bend. The longer
// 40 mm lever reaches the foil valley sooner, so limit the swing to 30°.
export const firstSeat=28
const d=stages[1],heel=68,root=splitter.skinR
export const firstReach=heel-firstSeat
const PI=Math.PI,pitch=PI/12,stroke=30*PI/180
const clip=(t:number)=>Math.max(0,Math.min(1,t))
const ease=(t:number)=>{t=clip(t);return t*t*(3-2*t)}
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const fixed=(x:number)=>mix(root,d.frontRi+1.2,ease((x-d.throat)/(d.mixed+d.diffuser-d.throat)))+
 d.slope*(d.pack-x)*(1-ease((d.pack-x)/7))
const thickness=(x:number)=>2-.8*ease((x-d.mixed)/d.diffuser)
const hingeR=fixed(heel)-1.1,pinR=1.88
const steel='#647f91',nickel='#cfdee5',bronze='#d39b53',blue='#264660',dark='#173044'
type Point=[number,number]
const axialRadius=88.5,rodLength=54,shoeX=52,shoeR=130.6
const samples=(a:number,b:number,n:number)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n))
const basis=new T.Matrix4().makeBasis(new T.Vector3(0,0,1),new T.Vector3(1,0,0),new T.Vector3(0,1,0))
const swing=(x:number,r:number,a:number)=>({
 x:heel+Math.cos(a)*(x-heel)-Math.sin(a)*(r-hingeR),
 r:hingeR+Math.sin(a)*(x-heel)+Math.cos(a)*(r-hingeR)
})
// Trim each face to the same bearing barrel. This leaves a visible round
// hinge at the diffuser instead of a radial bulkhead at the free nose.
function contactX(sign:number,inside:boolean){
 let lo=0,hi=pinR
 for(let i=0;i<28;i++){
   const u=(lo+hi)/2,x=heel+u*sign,y=fixed(x)-(inside?thickness(x):0)
   if(Math.hypot(u,y-hingeR)<pinR)lo=u
   else hi=u
 }
 return heel+hi*sign
}
const lipTop=contactX(-1,false),lipUnder=contactX(-1,true)
const aftTop=contactX(1,false),aftUnder=contactX(1,true)
export function firstEdge(percent:number,underside=false){return swing(firstSeat,root-(underside?2:0),-stroke*clip(percent/100))}
export function firstWall(x:number,percent:number,_w=0){
 if(x<=firstSeat)return root
 if(x>=aftTop)return fixed(x)
 const a=-stroke*clip(percent/100),edge=firstEdge(percent)
 // Flow tracks bridge the open interval in front of the raised shoe.
 if(x<edge.x)return mix(root,edge.r,(x-firstSeat)/(edge.x-firstSeat))
 if(x>=swing(lipTop,fixed(lipTop),a).x)return hingeR+Math.sqrt(Math.max(0,pinR*pinR-(x-heel)**2))
 let lo=firstSeat,hi=lipTop
 for(let i=0;i<22;i++){
   const u=(lo+hi)/2
   if(swing(u,fixed(u),a).x<x)lo=u
   else hi=u
 }
 return swing(hi,fixed(hi),a).r
}

function material(color:string,vertexColors=false){
 const m=new T.MeshStandardMaterial({color,metalness:.62,roughness:.31,side:T.DoubleSide,vertexColors})
 m.userData.keepColor=true
 return m
}

// Each cut face is flat-lit. The upper and lower skins, toe and
// tangential bearing share one rotating section; no corrugation is imposed.
function panel(parent:T.Group,count:number,n:number){
 const pos:number[]=[],rgb:number[]=[],idx:number[]=[]
 const vertices:{x:number,r:number,c:number,s:number}[]=[]
 function patch(rows:number,cols:number,at:(u:number,v:number)=>[number,number,number],color:string,flip=false){
   const offset=vertices.length,col=new T.Color(color)
   for(let j=0;j<=rows;j++)for(let k=0;k<=cols;k++){
     const [x,r,t]=at(j/rows,k/cols)
     vertices.push({x,r,c:Math.cos(t),s:Math.sin(t)})
     pos.push(0,0,0);rgb.push(col.r,col.g,col.b)
     if(!j||!k)continue
     const h=offset+(cols+1)*j+k
     if(flip)idx.push(h-cols-2,h-1,h,h-cols-2,h,h-cols-1)
     else idx.push(h-cols-2,h-cols-1,h,h-cols-2,h,h-1)
   }
 }
 const at=(u:number,v:number,k:number):[number,number,number]=>{
   const x=mix(firstSeat,k?lipUnder:lipTop,u)
   return [x,fixed(x)-2*k,(v-.5)*pitch]
 }
 for(const k of [0,1]){
   patch(40,n,(u,v)=>at(u,v,k),'#417f88',!!k)
   // A narrow edge finish shows the fixed/moving joint even at zero lift.
   const band=.72/(lipTop-firstSeat)
   patch(1,1,(u,v)=>at(u*band,k,v),'#486272',!k)
   patch(40,1,(u,v)=>at(band+u*(1-band),k,v),'#b5dae0',!k)
 }
 patch(1,n,(u,v)=>[firstSeat,root-2*u,(v-.5)*pitch],'#9ebac3')
 const g=new T.BufferGeometry(),points=new T.Float32BufferAttribute(pos,3)
 g.setAttribute('position',points);g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.setIndex(idx)
 const mesh=new T.InstancedMesh(g,material('#ffffff',true),count)
 mesh.frustumCulled=false;mesh.name='一级出口 · 后铰外扩导流瓣'
 const m=new T.Matrix4()
 for(let i=0;i<count;i++)mesh.setMatrixAt(i,m.makeRotationX(-(i+.5)*pitch))
 parent.add(mesh)
 return (a:number)=>{
   vertices.forEach(({x,r,c,s},k)=>{
     const p=swing(x,r,a)
     points.setXYZ(k,p.x,p.r*c,p.r*s)
   })
   points.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere()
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
 const h=batch()
 // The upper fork bolts directly to the dry face of the moving shell.
 // A shallow foot bridges the two ears, leaving the eye free between them.
 const foot=Math.sqrt((root-2)**2-3.15**2)-shoeR
 if(shoe)h.plate([[-4.7,foot],[-4.35,foot-.8],[4.35,foot-.8],[4.7,foot]],0,6.3,steel)
 h.bolt(0,0,.92,5.26,nickel)
 for(const z of [-1,1]){
   const toe:Point[]=samples(PI,2*PI,18).map(a=>[2.15*Math.cos(a),2.15*Math.sin(a)])
   const path:Point[]=shoe?[[-3.8,foot-.8],...toe,[3.8,foot-.8]]:[[2.65,-2.68],...ear(0,-1),[2.65,2.68]]
   h.plate(path,1.85*z,1.16,steel,[[0,0]])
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
 const u=samples(heel+pinR,d.pack-22,48).concat(samples(d.pack-22,d.pack-7,4).slice(1),samples(d.pack-7,d.pack,15).slice(1))
 const pin=(a:number):Point=>[heel+pinR*Math.cos(a),hingeR+pinR*Math.sin(a)]
 const up=Math.atan2(fixed(aftTop)-hingeR,aftTop-heel)
 const down=Math.atan2(fixed(aftUnder)-thickness(aftUnder)-hingeR,aftUnder-heel)
 ring('二级热侧扩压内壁',[
    ...u.map((x):Point=>[x,fixed(x)]),...u.reverse().map((x):Point=>[x,fixed(x)-thickness(x)]),
    ...samples(down,up,18).map(pin)],'#456679')
 ring('外扩瓣后铰座',samples(0,2*PI,64).slice(0,-1).map(pin),steel)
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
 const liftPin=instances(fork(true),'外扩瓣下表面双耳座')
 const slidePin=instances(fork(false),'同步环双耳与销轴')
 const link=instances(rod(),'一级外扩联动杆 · '+rodLength+' mm')
 const ram=batch(),piston=batch()
 ram.shaft(0,1,1.46,steel);piston.shaft(0,1,1.01,nickel)
 const ramA=instances(ram.finish(),'外扩作动器伸缩套筒',8)
 const ramB=instances(piston.finish(),'外扩作动器推杆',8)
 instances(motor(),'一级驱动电机与后吊架',8)(0,R)
 // A fixed-length link connects each upper bracket to a common axial ring.
 // Three motors, 120° apart, drive the ring from the diffuser's dry side.
 let previous=-1
 function setOpening(percent:number){
   if(percent===previous)return
   const angle=-stroke*clip(percent/100)
   const p=swing(shoeX,shoeR,angle)
   const x=p.x+Math.sqrt(rodLength**2-(p.r-R)**2)
   move(angle);liftPin(p.x,p.r,angle);slidePin(x,R)
   link(p.x,p.r,Math.atan2(R-p.r,x-p.x))
   unison.position.x=x
   const a=x+5.25,b=(95+a)*.5
   ramA(b,R,0,95-b);ramB(a,R,0,b-a)
   previous=percent
 }
 setOpening(0)
 return setOpening
}

