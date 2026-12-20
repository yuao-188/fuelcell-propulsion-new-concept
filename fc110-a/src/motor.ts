import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {drive} from './design'

type Pt=[number,number]
type Turned=(path:Pt[],half:boolean)=>T.BufferGeometry
const {vents,front,rear,shaftR,slotLo,slotHi}=drive
const pitch=2*Math.PI/vents
const angleHalf=pitch/2
const mid=(front+rear)/2
const plate=15
const left=front+plate,right=rear-plate
const rotorLo=left+2,rotorHi=right-2

// One tooth or one bridge in the YZ plane. An even number of sectors
// places the cut through the centres of the two opposite ventilation slots.
function sector(a:number,b:number,ri:number,ro:number,halfAngle:number,fillet=0){
 const corners:T.Vector2[]=[]
 const point=(r:number,t:number)=>corners.push(new T.Vector2(r*Math.cos(t),r*Math.sin(t)))
 const f=Math.min(fillet,(ro-ri)/3)
 const angle=(r:number)=>halfAngle+f/r
 for(let i=0;i<=12;i++)point(ri,angle(ri)*(1-i/6))
 const corner=(r:number,s:number,dir:number,back=false)=>{
   if(!f)return
   for(let i=1;i<=8;i++){
     const u=(back?8-i:i)*Math.PI/16
     point(r+dir*f*(1-Math.cos(u)),s*(halfAngle+f/r*(1-Math.sin(u))))
   }
 }
 corner(ri,-1,1)
 if(f)point(ro-f,-halfAngle)
 corner(ro,-1,-1,true)
 for(let i=f?1:0;i<=12;i++)point(ro,angle(ro)*(i/6-1))
 corner(ro,1,-1)
 if(f)point(ri+f,halfAngle)
 corner(ri,1,1,true)
 if(f)corners.pop()
 const poly=new T.Shape(corners)
 const g=new T.ExtrudeGeometry(poly,{depth:b-a,bevelEnabled:false})
 const basis=new T.Matrix4().makeBasis(new T.Vector3(0,1,0),new T.Vector3(0,0,1),new T.Vector3(1,0,0))
 g.applyMatrix4(basis.setPosition(a,0,0))
 return g
}

// A racetrack turn wrapped around a radial stator tooth. Each straight
// run and each quarter bend has its own tangent-aligned circular section.
function turn(radius:number,layer:number){
 const tube=1.47, segments=10
 const phi=(.125+.045*layer)
 const y=radius*Math.cos(phi),z=radius*Math.sin(phi)
 const reach=52+layer*4.3,bend=4.6+layer*3.4
 const p:number[]=[],n:number[]=[],ix:number[]=[]
 for(let quadrant=0;quadrant<4;quadrant++){
   const cx=mid+(quadrant===0||quadrant===3?1:-1)*(reach-bend)
   const cz=(quadrant<2?1:-1)*(z-bend)
   for(let j=0;j<=8;j++){
     const a=(quadrant+j/8)*Math.PI/2, ca=Math.cos(a),sa=Math.sin(a)
     const bx=cx+bend*ca,bz=cz+bend*sa
     for(let k=0;k<segments;k++){
       const s=2*Math.PI*k/segments
       const nx=ca*Math.cos(s),ny=Math.sin(s),nz=sa*Math.cos(s)
       p.push(bx+tube*nx,y+tube*ny,bz+tube*nz)
       n.push(nx,ny,nz)
       const row=quadrant*9+j,next=(row+1)%36
       const i0=row*segments+k,i1=row*segments+(k+1)%segments
       const j0=next*segments+k,j1=next*segments+(k+1)%segments
       ix.push(i0,i1,j1,i0,j1,j0)
     }
   }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(p,3))
 g.setAttribute('normal',new T.Float32BufferAttribute(n,3))
 g.setIndex(ix)
 return g
}

export function createDrive(motor:T.Group,turned:Turned){
 const part=(name:string)=>{const g=new T.Group();g.name=name;motor.add(g);return g}
 const caps=part('主电机前后通风端盖'),shell=part('定子机座与外壳'),coils=part('定子铜绕组')
 const shaft=part('实心轴与通风转子'),core=part('定子铁芯')
 const updates:((half:boolean)=>void)[]=[]
 const mat=(color:string,finish:string,keep=false)=>{
   const m=new T.MeshStandardMaterial({color,roughness:.29,metalness:.77,side:T.DoubleSide})
   m.userData={finish,keepColor:keep}
   return m
 }
 const silver=mat('#c1d2de','motor-machined-endcaps')
 const alloy=mat('#92a7b7','motor-rotor-steel')
 const dark=mat('#334452','casing-satin')
 const steel=mat('#687b8b','motor-laminated-steel')
 const lam=mat('#455967','motor-laminated-steel')
 const gold=mat('#b68d43','motor-stator-housing')
 const cover=mat('#627c91','casing-satin',true)
 const vent=mat('#294157','motor-laminated-steel',true)
 vent.roughness=.52
 const copper=mat('#d97536','motor-copper-windings',true)
 copper.roughness=.26
 const varnish=mat('#793819','motor-copper-windings',true)
 const brass=mat('#bf9150','casing-satin')
 const info=(name:string,m:T.MeshStandardMaterial)=>({id:name,finish:m.userData.finish})
 const form=(parent:T.Group,name:string,path:Pt[],m:T.MeshStandardMaterial,cut=true)=>{
   const g=turned(path,false),mesh=new T.Mesh(g,m)
   mesh.name=name;mesh.userData=info(name,m);parent.add(mesh)
   if(cut){
     const section=turned(path,true)
     updates.push(h=>mesh.geometry=h?section:g)
   }
 }
 const ring=(g:T.Group,name:string,x:number,to:number,r:number,R:number,m:T.MeshStandardMaterial,cut=true)=>
   form(g,name,[[x,r],[x,R],[to,R],[to,r]],m,cut)
 const array=(parent:T.Group,name:string,g:T.BufferGeometry,m:T.MeshStandardMaterial)=>{
   const o=new T.InstancedMesh(g,m,vents)
   o.name=name;o.userData=info(name,m)
   for(let i=0;i<vents;i++)o.setMatrixAt(i,new T.Matrix4().makeRotationX(-(i+.5)*pitch))
   parent.add(o)
   updates.push(h=>o.count=h?vents/2:vents)
 }

 // Shaft and fan flange stay whole in a longitudinal section.
 form(shaft,'实心主轴',[[210,0],[210,shaftR],[rear,shaftR],[rear,0]],alloy,false)
 form(shaft,'风扇联轴盘',[[210,shaftR],[210,33.5],[216,33.5],[217.5,32],[222,26],[241,26],[243,24],[243,shaftR]],silver,false)
 ring(shaft,'主轴定位箍',225,233,26,27.8,dark,false)
 ring(shaft,'止动肩',243,front,shaftR,25,brass,false)
 for(const x of [front,right]){
   const fore=x===front, label=fore?'前':'后'
   ring(caps,label+'端轴承内圈',x,x+plate,shaftR,25,silver)
   ring(caps,label+'端轴承外圈',x,x+plate,31,slotLo,dark)
   ring(caps,label+'轴承保持架',x+.6,x+plate-.6,25,31,steel)
   ring(caps,label+'端盖止口',x+4,x+11,150,151,alloy)
   form(caps,label+'通风端盖',[[x,slotHi],[x,148.5],[x+1.5,150],[x+plate-1.5,150],
     [x+plate,148.5],[x+plate,slotHi]],cover)
   array(caps,label+'端盖窗间筋',sector(x,x+plate,slotLo,slotHi,.068,3),vent)
   for(const [r,w] of [[74,1.3],[133,1.6]]){
     const pos=fore?x-1:x+plate
     ring(caps,label+'端盖车削凸缘',pos,pos+1,r,r+w,silver)
   }
   const bolt=new T.CylinderGeometry(3.45,3.65,2.45,6)
   bolt.rotateZ(Math.PI/2).translate(fore?x-1.225:x+plate+1.225,121,0)
   array(caps,label+'端盖紧固件',bolt,silver)
 }
 ring(shaft,'转子内筒',rotorLo,rotorHi,shaftR,slotLo,steel)
 ring(shaft,'转子外筒',rotorLo,rotorHi,slotHi,66.5,steel)
 array(shaft,'转子轴向通风槽间筋',sector(rotorLo,rotorHi,slotLo,slotHi,.059,2),vent)
 ring(shaft,'转子磁极',rotorLo+2,rotorHi-2,66.5,68.4,brass)
 ring(shaft,'转子护套',rotorLo+2,rotorHi-2,68.4,69,alloy)
 for(const x of [rotorLo,rotorHi-2])ring(shaft,'转子压圈',x,x+2,66.5,69,dark)

 // The aluminium housing is separate from both the stator and its windings.
 ring(shell,'金色主电机机座',left,right,135,144,gold)
 ring(shell,'定子背轭',left+4,right-4,125,135,lam)
 for(let i=0;i<39;i++){
   const x=mid-58+i*3
   ring(shell,'定子铁芯叠片',x,x+2.52,123,125,steel)
 }
 const tooth=sector(mid-48,mid+48,76,123,.086)
 array(core,'定子齿',tooth,lam)
 array(core,'定子齿靴',sector(mid-49,mid+49,70,76,angleHalf-.016),steel)
 for(let layer=0;layer<3;layer++){
   const loops=Array.from({length:14},(_,i)=>turn(78.45+i*3.25,layer))
   array(coils,'漆包铜线 · 第'+(layer+1)+'层',mergeGeometries(loops),layer===2?copper:varnish)
   loops.forEach(g=>g.dispose())
 }
 return {caps,coils,shell,section:(half:boolean)=>updates.forEach(fn=>fn(half))}
}
