import * as T from 'three'
import {stages} from './design'
export const rad=Math.PI/180
export const point=(x:number,r:number,a:number)=>new T.Vector3(x,r*Math.cos(a*rad),-r*Math.sin(a*rad))
export const rails=[
 {dx:12,theta:107,bore:4.25,tube:3.85,r:0,size:18},
 {dx:27,theta:49,bore:2.9,tube:2.15,r:28,size:4},
 {dx:49,theta:14,bore:2.9,tube:2.15,r:28,size:4},
 {dx:67,theta:158,bore:4.25,tube:3.85,r:27.4,size:8.1}
]
export const ports=stages.flatMap((s,i)=>rails.map((v,k)=>({
 x:s.x+v.dx,a:v.theta,h:v.bore+1,level:i,service:k
})))
export const exits=[{x:1950.5,a:158,h:9.1,service:3},{x:1965,a:49,h:5,service:1},{x:1977,a:14,h:5,service:2}]
// Develop a cylindrical shell into axial strips. At a penetration the lateral
// boundary is the exact intersection x²+(R sin Δθ)²=b² on each of the two skins.
type Cut={x:number,a:number,h:number}
export function sleeve(start:number,end:number,ri:number,ro:number,cuts:Cut[],half:boolean,material:T.Material,name:string){
 const coords:number[]=[],normals:number[]=[]
 const add=(p:T.Vector3,n:T.Vector3)=>{coords.push(...p.toArray());normals.push(...n.toArray())}
 function quad(a:T.Vector3,b:T.Vector3,c:T.Vector3,d:T.Vector3,dir=0){
  const n=dir?null:new T.Vector3().crossVectors(b.clone().sub(a),d.clone().sub(a)).normalize()
  for(const p of [a,b,c,a,c,d])add(p,n||new T.Vector3(0,p.y,p.z).normalize().multiplyScalar(dir))
 }
 const stop=half?180:360
 for(let k=0;k<cuts.length;k++){
   const {x,a,h}=cuts[k],lo=k?(cuts[k-1].x+cuts[k-1].h+x-h)/2:start
   const hi=k<cuts.length-1?(x+h+cuts[k+1].x-cuts[k+1].h)/2:end
   if(lo>x-h||hi<x+h)throw Error('overlapping sleeve stations')
   const phi=(r:number,t:number)=>Math.asin(h*Math.sin(t)/r)/rad
   for(const r of [ri,ro]){
     const angle=phi(r,Math.PI/2)
     for(const [a0,a1] of [[0,a-angle],[a+angle,stop]]){
       const n=Math.ceil((a1-a0)/3)
       for(let j=0;j<n;j++){
         const u=a0+(a1-a0)*j/n,v=a0+(a1-a0)*(j+1)/n
         quad(point(lo,r,u),point(hi,r,u),point(hi,r,v),point(lo,r,v),r===ro?1:-1)
       }
     }
   }
   for(const sign of [-1,1]){
     for(let j=0;j<18;j++){
       const l=Math.PI*(j/18-.5),m=l+Math.PI/18
       const edge=(r:number,t:number)=>point(x+sign*h*Math.cos(t),r,a+phi(r,t))
       for(const r of [ri,ro]){
         const far=sign>0?hi:lo
         quad(edge(r,l),edge(r,m),point(far,r,a+phi(r,m)),point(far,r,a+phi(r,l)),r===ro?1:-1)
       }
       quad(edge(ri,l),edge(ri,m),edge(ro,m),edge(ro,l))
     }
   }
 }
 if(half)for(const a of [0,180])quad(point(start,ri,a),point(end,ri,a),point(end,ro,a),point(start,ro,a))
 for(const x of [start,end])for(let j=0;j<stop;j+=3)quad(point(x,ri,j),point(x,ri,j+3),point(x,ro,j+3),point(x,ro,j))
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(coords,3));geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
 const o=new T.Mesh(geo,material);o.name=name;return o
}
