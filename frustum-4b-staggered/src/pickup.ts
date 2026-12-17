import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

type Pt=[number,number]
const D=Math.PI/180, step=2*Math.PI/16
const steel='#a6bac5',edge='#e5ecea',dark='#354e5c',gold='#bd8852',lip='#628b9b',accent='#378a8a'
const circ=(x:number,r:number,t:number,d=0)=>new T.Vector3(x,r*Math.cos(t)+d*Math.sin(t),-r*Math.sin(t)+d*Math.cos(t))
const Y=new T.Vector3(0,1,0)
export function setting(t:number,radius:number,offset:number){
 const r=Math.sqrt(radius**2-(offset*Math.sin(t))**2)+offset*Math.cos(t)
 const s=(r-78)/34,c=Math.sqrt(1-s*s)
 const px=2026-14*c+8*s,pr=78+14*s+8*c
 return {r,s,c,x:2026-34*c,px,pr,ring:px+Math.sqrt(29.5**2-(92-pr)**2)}
}
// The hinge is fixed to the R78 leading face of the return elbow. The forward
// edges describe a circle. A small vertical shift allows differential trim.
export function createPickup(half:boolean,radius:number,offset:number){
 const g=new T.Group(),batches=new Map<string,T.BufferGeometry[]>()
 g.name='尾端长回流取气口 · 16 瓣'
 const put=(geo:T.BufferGeometry,m:string)=>{
   if(!batches.has(m))batches.set(m,[])
   if(geo.index){const a=geo.toNonIndexed();geo.dispose();geo=a}
   geo.deleteAttribute('uv')
   batches.get(m)!.push(geo)
 }
 const stop=half?Math.PI:Math.PI*2
 function skin(color:string,lo:number,hi:number,pts:(t:number)=>Pt[],n:number){
   const v:number[]=[],ix:number[]=[]
   const f=pts(lo).length
   for(let k=0;k<f;k++)for(let j=0;j<=n;j++){
     const t=lo+(hi-lo)*j/n,p=pts(t),o=v.length/3
     for(const l of [k,(k+1)%f])v.push(...circ(p[l][0],p[l][1],t).toArray())
     if(j)ix.push(o-2,o-1,o+1,o+1,o,o-2)
   }
   for(const t of [lo,hi]){
     const p=pts(t),o=v.length/3
     for(const [x,r] of p)v.push(...circ(x,r,t).toArray())
     for(const tri of T.ShapeUtils.triangulateShape(p.map(p=>new T.Vector2(...p)),[]))ix.push(...tri.map(i=>o+i))
   }
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.setIndex(ix);geo.computeVertexNormals();put(geo,color)
 }
 function bar(a:T.Vector3,b:T.Vector3,r:number,c:string,n=12){
   const d=b.clone().sub(a),q=new T.CylinderGeometry(r,r,d.length(),n)
   q.applyQuaternion(new T.Quaternion().setFromUnitVectors(Y,d.normalize()))
   const mid=a.clone().lerp(b,.5)
   put(q.translate(mid.x,mid.y,mid.z),c)
 }
 // Slender webs keep the actuator feet outside the fixed gold turn.
 for(let j=0;j<(half?8:16);j++){
   const t0=j*step,t=t0+.5*step,{px,pr,s,c,ring}=setting(t,radius,offset)
   const petal=(m:string,a:number,b:number,points:Pt[],n=6)=>skin(m,t0+step*a,t0+step*b,h=>{
     const e=setting(h,radius,offset)
     return points.map(([u,d])=>[2026-u*e.c,78+u*e.s+d])
   },n)
   petal(j%2?lip:'#6d94a1',0,1,[[0,0],[34,0],[34,2.45],[0,2.45]])
   petal(edge,0,1,[[34,0],[34.8,.25],[35.2,1.18],[34.9,2],[34,2.45]])
   for(const side of [0,.946])petal(dark,side,side+.054,[[.4,2.44],[32,2.44],[32,2.94],[.4,2.94]],1)
   petal(accent,.09,.91,[[28,2.44],[29.1,2.44],[29.1,2.55],[28,2.55]])
   const p=(x:number,r:number,w=0)=>circ(x,r,t,w)
   bar(p(2026,81,-7.4),p(2026,81,7.4),1.7,steel)
   for(const w of [-1,1]){
     bar(p(2026,81,w*4.15),p(2026,81,w*5.8),2.05,gold)
     bar(p(2026,81,w*7.4),p(2026,81,w*8.3),1.08,dark,6)
     bar(p(2026-14*c+2*s,78+14*s+2*c,w*2.2),p(px,pr,w*2.2),1.3,dark)
   }
   const a=p(px,pr),b=p(ring,92)
   bar(a,b,1.12,edge)
   bar(a.clone().lerp(b,.19),a.clone().lerp(b,.79),1.59,steel)
   for(const [x,r] of [[px,pr],[ring,92]]){
     bar(p(x,r,-3.35),p(x,r,3.35),1.68,dark)
     bar(p(x,r,-3.68),p(x,r,3.68),1.05,gold,6)
   }
   if(j%4===1){
     const x=2080,rt=97
     bar(p(x,32),p(x,rt),2.6,dark)
     bar(p(x,33),p(x,38),4.2,steel)
     bar(p(ring,93),p(ring,rt),2.3,dark)
     bar(p(ring,rt),p(2066,rt),1.55,edge)
     bar(p(2057,rt),p(x,rt),3.45,dark)
     bar(p(2061,rt),p(2077,rt),3.65,steel)
     bar(p(2057,rt),p(2059,rt),3.68,gold)
     bar(p(x-2,rt),p(x+1.9,rt),3.6,steel,6)
   }
 }
 skin(steel,0,stop,t=>{const x=setting(t,radius,offset).ring
   return [[x-2,89.3],[x+2,89.3],[x+2,93.6],[x+1,94.4],[x-2,94.4]]
 },half?80:160)
 skin(gold,0,stop,t=>{const x=setting(t,radius,offset).ring
   return [[x-.83,94.4],[x+.35,94.4],[x+.35,94.6],[x-.83,94.6]]
 },half?80:160)
 const core=(x:number)=>33-(x-2073)*8/43
 skin(steel,0,stop,()=>[[2076,core(2076)],[2084,core(2084)],[2084,33.5],[2076,34.5]],half?64:128)
 for(const [color,list] of batches){
   const geo=mergeGeometries(list)
   for(const item of list)item.dispose()
   const o=new T.Mesh(geo,new T.MeshStandardMaterial({color,metalness:.58,roughness:.29,side:T.DoubleSide}))
   o.name=color===lip?'收扩唇片':color===edge?'圆唇与推杆':'铰接与作动机构'
   g.add(o)
 }
 return g
}
