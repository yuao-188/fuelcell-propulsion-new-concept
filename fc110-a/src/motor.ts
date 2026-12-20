import * as T from 'three'
import {drive} from './design'

type Pt=[number,number]
type Turned=(path:Pt[],half:boolean)=>T.BufferGeometry
const {vents,front,rear,shaftR,slotLo,slotHi}=drive
const pitch=2*Math.PI/vents
const plate=15
const left=front+plate,right=rear-plate

// Each end cover has twelve rounded ventilation windows.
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

export function createDrive(motor:T.Group,turned:Turned){
 const updates:((half:boolean)=>void)[]=[]
 const mat=(color:string,finish:string,keep=false)=>{
   const m=new T.MeshStandardMaterial({color,roughness:.29,metalness:.77,side:T.DoubleSide})
   m.userData={finish,keepColor:keep}
   return m
 }
 const silver=mat('#c1d2de','motor-machined-endcaps')
 const alloy=mat('#92a7b7','motor-rotor-steel')
 const dark=mat('#334452','casing-satin')
 const gold=mat('#b68d43','motor-stator-housing')
 const vent=mat('#314858','casing-satin',true)
 vent.roughness=.52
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

 // A single gold barrel with two cover plates. Keep the shaft solid
 // and the through-vents open without modelling electrical internals.
 ring(motor,'实心主轴',210,rear,0,shaftR,alloy,false)
 form(motor,'风扇联轴盘',[[210,shaftR],[210,33.5],[216,33.5],[222,26],[front,26],[front,shaftR]],silver,false)
 ring(motor,'主轴套',front,rear,shaftR,slotLo,dark)
 ring(motor,'主电机筒体',left,right,slotHi,144,gold)
 for(const x of [front,right]){
   const label=x===front?'前':'后'
   ring(motor,label+'盖止口',x+4,x+11,150,151,alloy)
   form(motor,label+'端盖',[[x,slotHi],[x,148.5],[x+1.5,150],[x+plate-1.5,150],
     [x+plate,148.5],[x+plate,slotHi]],silver)
   array(motor,label+'盖窗间筋',sector(x,x+plate,slotLo,slotHi,.068,3),vent)
 }
 return (half:boolean)=>updates.forEach(fn=>fn(half))
}

