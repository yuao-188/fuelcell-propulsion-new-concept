import * as T from 'three'
import {splitter} from './design'
import {firstSeat as seat} from './firstGate'

type P=[number,number]
const PI=Math.PI,TAU=2*PI, {gap,noseR,skinR,turnDepth,barrelR}=splitter
const arc=(n:number,f:(t:number)=>P)=>Array.from({length:n+1},(_,j)=>f(j/n))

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
 const span=sector?PI/12:half?PI:TAU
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
 // Approach the short lip from downstream. Stop the dry face precisely
 // at the moving toe, tangent to its underside with no overlapping flange.
 const angle=PI/4, a=turnDepth+wall-neck, b=floor+wall-pivot
 const rear=arc(32,t=>[neck+a*Math.cos(t*angle),pivot+b*Math.sin(t*angle)])
 const [x0,r0]=rear[rear.length-1],r1=skinR-2
 const cx=x0-a/b*Math.tan(angle)*(r1-r0)
 const fillet=arc(28,t=>[(1-t)**2*x0+2*t*(1-t)*cx+t*t*seat,r0+(r1-r0)*t*(2-t)])
 surface('一级环形集气腔 · 回弯壁',[
   [seat,skinR],...nose,...upper,...lower(0).slice(1),...back.slice().reverse(),
   ...rear.slice(1),...fillet.slice(1)
 ],'#456679','#90b1c0')

 return root
}
