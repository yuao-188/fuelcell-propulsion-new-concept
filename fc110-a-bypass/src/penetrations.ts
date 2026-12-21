import * as T from 'three'
import {stages,serviceR,splitter,tail} from './design'
export const rad=Math.PI/180
export const point=(x:number,r:number,a:number)=>new T.Vector3(x,r*Math.cos(a*rad),-r*Math.sin(a*rad))

// The three off-axis trunks follow the sleeve contraction once the first
// return is closed. The original first-stage and exchanger fittings stay at R43.
export const endOffset=43, compactOffset=serviceR-20.5
const neck=stages[0].end+splitter.seat+2
export const sleeveBlend={neck,reduced:neck+37,flare:tail+4,wide:tail+18}

// The four through-wall branches are ordered by medium, not by axial station.
// Every tap is measured from its own stack's front plane. Keep adjacent ferrules clear.
export function railsFor(i:number) {
 const {span}=stages[i],r=i?compactOffset:endOffset
 return [
  {dx:26,theta:107,bore:4.25,r:0,size:18},
  {dx:14,theta:49,bore:2.9,r,size:4},
  {dx:span-26,theta:14,bore:2.9,r,size:4},
  {dx:span-14,theta:158,bore:4.25,r,size:8.1}
 ]
}
export const rails=railsFor(0)
export const ports=stages.flatMap((s,i)=>railsFor(i).map((v,k)=>({
 x:s.x+v.dx,a:v.theta,h:v.bore+1,level:i,service:k
}))).sort((a,b)=>a.x-b.x)
// Develop a cylindrical shell into axial strips. At a penetration the lateral
// boundary is the exact intersection x²+(R sin Δθ)²=b² on each of the two skins.
type Cut={x:number,a:number,h:number}
export function sleeve(start:number,end:number,ri:number,ro:number,cuts:Cut[],half:boolean,material:T.Material,name:string,taper=0){
 const radius=(x:number,r:number)=>r-(x-start)*taper
 const on=(x:number,r:number,a:number)=>point(x,radius(x,r),a)
 const coords:number[]=[],normals:number[]=[]
 const add=(p:T.Vector3,n:T.Vector3)=>{coords.push(...p.toArray());normals.push(...n.toArray())}
 function quad(a:T.Vector3,b:T.Vector3,c:T.Vector3,d:T.Vector3,dir=0){
  const n=dir?null:new T.Vector3().crossVectors(b.clone().sub(a),d.clone().sub(a)).normalize()
  for(const p of [a,b,c,a,c,d])add(p,n||new T.Vector3(0,p.y,p.z).normalize().add(new T.Vector3(taper,0,0)).normalize().multiplyScalar(dir))
 }
 const stop=half?180:360
 cuts=cuts.filter(c=>c.x+c.h>start && c.x-c.h<end).sort((a,b)=>a.x-b.x)
 if(!cuts.length) for(let j=0;j<stop;j+=3)for(const r of [ri,ro]){
   quad(on(start,r,j),on(end,r,j),on(end,r,j+3),on(start,r,j+3),r===ro?1:-1)
 }
 for(let k=0;k<cuts.length;k++){
   const {x,a,h}=cuts[k],lo=k?(cuts[k-1].x+cuts[k-1].h+x-h)/2:start
   const hi=k<cuts.length-1?(x+h+cuts[k+1].x-cuts[k+1].h)/2:end
   if(lo>x-h||hi<x+h)throw Error('overlapping sleeve stations')
   const phi=(r:number,t:number)=>Math.asin(h*Math.sin(t)/r)/rad
   for(const r of [ri,ro]){
     const angle=phi(radius(x,r),Math.PI/2)
     for(const [a0,a1] of [[0,a-angle],[a+angle,stop]]){
       const n=Math.ceil((a1-a0)/3)
       for(let j=0;j<n;j++){
         const u=a0+(a1-a0)*j/n,v=a0+(a1-a0)*(j+1)/n
         quad(on(lo,r,u),on(hi,r,u),on(hi,r,v),on(lo,r,v),r===ro?1:-1)
       }
     }
   }
   for(const sign of [-1,1]){
     for(let j=0;j<18;j++){
       const l=Math.PI*(j/18-.5),m=l+Math.PI/18
       const angle=(r:number,t:number)=>a+phi(radius(x+sign*h*Math.cos(t),r),t)
       const edge=(r:number,t:number)=>on(x+sign*h*Math.cos(t),r,angle(r,t))
       for(const r of [ri,ro]){
         const far=sign>0?hi:lo
         quad(edge(r,l),edge(r,m),on(far,r,angle(r,m)),on(far,r,angle(r,l)),r===ro?1:-1)
       }
       quad(edge(ri,l),edge(ri,m),edge(ro,m),edge(ro,l))
     }
   }
 }
 if(half)for(const a of [0,180])quad(on(start,ri,a),on(end,ri,a),on(end,ro,a),on(start,ro,a))
 for(const x of [start,end])for(let j=0;j<stop;j+=3)quad(on(x,ri,j),on(x,ri,j+3),on(x,ro,j+3),on(x,ro,j))
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(coords,3));geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
 const o=new T.Mesh(geo,material);o.name=name;return o
}
