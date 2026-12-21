import * as T from 'three'
import {splitter,stages} from './design'

type P=[number,number]
const PI=Math.PI,TAU=2*PI, {gap,noseR,skinR,turnDepth,seat,barrelR}=splitter
const arc=(n:number,f:(t:number)=>P)=>Array.from({length:n+1},(_,j)=>f(j/n))
const smooth=(t:number)=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)}

// Axial stations use the first stack outlet as x=0.
export function createSplitter(half:boolean,sector=false){
 const root=new T.Group()
 root.name='一级集气腔与固定圆鼻分流唇'
 const mat=(c:string,cut=false)=>{
   const m=new T.MeshStandardMaterial({color:c,metalness:cut?.36:.66,roughness:cut?.34:.285,side:T.DoubleSide})
   m.userData.keepColor=true
   return m
 }
 // Match the angular samples of the fixed hot-side wall at the joint.
 const span=sector?PI/144:half?PI:TAU
 const segments=sector?48:half?240:480
 const basis=new T.Matrix4().makeBasis(new T.Vector3(0,0,1),new T.Vector3(1,0,0),new T.Vector3(0,1,0))
 function surface(name:string,path:P[],color:string,cut:string){
   const section=path.map(([x,r])=>new T.Vector2(r,x))
   const shape=new T.LatheGeometry([...section,section[0]],segments,TAU-span,span)
   shape.applyMatrix4(basis)
   const m=new T.Mesh(shape,mat(color));m.name=name;root.add(m)
   if(half||sector){
     const edge=new T.ShapeGeometry(new T.Shape(path.map(([x,r])=>new T.Vector2(x,r))))
     const slice=new T.Mesh(edge,mat(cut,true))
     slice.name=name+'剖口';root.add(slice)
     const other=slice.clone();other.rotation.x=-span;root.add(other)
   }
 }

 // One fixed shell from the Ø133 centre body around the return bend,
 // over the round splitter nose and on to the stage-two guide wall.
 const rad=skinR-noseR, floor=noseR-rad
 const nose=arc(30,t=>[gap+rad*(1-Math.sin(t*PI)),noseR+rad*Math.cos(t*PI)])
 const pivot=100,wall=2.2,neck=24,foot=14
 const upper=arc(44,t=>[neck+(turnDepth-neck)*Math.sin(t*PI/2),pivot+(floor-pivot)*Math.cos(t*PI/2)])
 const lower=(w:number)=>arc(42,t=>[foot+w+(turnDepth-foot)*Math.cos(t*PI/2),pivot-(pivot-barrelR)*Math.sin(t*PI/2)])
 const back=lower(wall)
 // Blend the dry side into the R137 seat without a slit behind the nose.
 const angle=.60*PI/2, a=turnDepth+wall-neck, b=floor+wall-pivot
 const rear=arc(32,t=>[neck+a*Math.cos(t*angle),pivot+b*Math.sin(t*angle)])
 const [x0,r0]=rear[rear.length-1],r1=skinR-2
 const cx=x0-a/b*Math.tan(angle)*(r1-r0)
 const fillet=arc(20,t=>[(1-t)**2*x0+2*t*(1-t)*cx+t*t*(seat-2),r0+(r1-r0)*t*(2-t)])
 surface('一级环形集气腔 · 回弯壁',[
   [seat,skinR],...nose,...upper,...lower(0).slice(1),...back.slice().reverse(),
   ...rear.slice(1),...fillet.slice(1),[seat,r1]
 ],'#456679','#90b1c0')

 // Match the rear wall at both roots, then close against the stack bore.
 // The shallow aft relief keeps the two skins apart until the end face.
 const d=stages[1],land=d.pack,topR=stages[0].ri
 const transition=(depth:number)=>{
   const r=topR-depth
   const k=back.findIndex(([_,y])=>y<r)
   const p=back[k-1],q=back[k]
   const start=p[0]+(q[0]-p[0])*(p[1]-r)/(p[1]-q[1])
   return arc(84,t=>{
     const x=start+(land-start)*t
     const relief=.6*smooth((land-x)/12)
     return [x,r+(d.frontRi-topR-relief)*smooth(t/.8)]
   })
 }
 const heel=back.filter(p=>p[1]>topR-1.6&&p[1]<topR).reverse()
 surface('回弯后座与二级过渡壁',[...transition(0),...transition(1.6).reverse(),...heel],'#637c90','#d3e0e4')
 return root
}
