import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {headers,nozzleR} from './headers'
import {stages,span} from './design'
import {sleeve,point as P,ports,exits,rails,rad} from './penetrations'

export const lineColors=[...headers.map(t=>t.color),'#7851bf','#51749e']
export const lineNames=[...headers.map(t=>t.name),'液氢预热','独立排水']
const X=new T.Vector3(1,0,0),Y=new T.Vector3(0,1,0)
const steel='#9badba',polish='#dae4e9',deep='#344c5f',warm='#ca9254'
const ve=(a:number)=>P(0,1,a)
const cylAxis=(p:T.Vector3,v:T.Vector3,d:number)=>p.clone().addScaledVector(v,d)
type V=T.Vector3
// Keep full passages and the isolated system on the same station table.
// Batch by medium to keep orbiting and individual circuit visibility inexpensive.
export function circuit(half:boolean,only=-1,last=only){
 const root=new T.Group(), parts=Array.from({length:6},(_,i)=>{const m=new T.Group();m.name=lineNames[i];root.add(m);return m})
 const batches=new Map<string,T.BufferGeometry[]>()
 let id=0
 function add(g:T.BufferGeometry,c:string){
   const key=id+'/'+c
   if(!batches.has(key))batches.set(key,[])
   if(g.index){const b=g.toNonIndexed();g.dispose();g=b}
   g.deleteAttribute('uv')
   batches.get(key)!.push(g)
 }
 function post(p:V,q:V,r:number,c:string,n=16,r2=r){
   const d=q.clone().sub(p)
   const geo=new T.CylinderGeometry(r2,r,d.length(),n)
   geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(Y,d.normalize()))
   const m=p.clone().lerp(q,.5)
   add(geo.translate(m.x,m.y,m.z),c)
 }
 const stem=(x:number,a:number,start:number,end:number,r:number,c:string,n=20,r2=r)=>post(P(x,start,a),P(x,end,a),r,c,n,r2)
 const shaft=(start:number,end:number,r:number,a:number,d:number,c:string,n=20,d2=d)=>post(P(start,r,a),P(end,r,a),d,c,n,d2)
 function ferrule(p:V,d:V,r:number,w=1,c=steel){
   const envelope=r>7.8?9.04:Infinity // axial trunk unions fit between R18 and R36.9
   for(const [u,v,m,color,n] of [[-2.35,-1.45,1.14,deep,20],[-1.45,.95,1.35,c,6],[.95,1.5,1.15,polish,20],[1.5,2.25,1.13,deep,20]] as const)
     post(cylAxis(p,d,u*w),cylAxis(p,d,v*w),Math.min(m*r,envelope),color,n)
 }
 function line(pts:V[],r:number,c:string,smooth=true,n=10){
   const path=new T.CatmullRomCurve3(pts,false,'centripetal')
   add(new T.TubeGeometry(path,smooth?Math.max(25,pts.length*4):pts.length-1,r,n,false),c)
 }
 const arc=(x:number,r:number,a:number,b:number,d:number,c:string,N=24)=>line(Array.from({length:N+1},(_,j)=>P(x,r,a+(b-a)*j/N)),d,c,false,14)
 const mat=(color:string,metal=.38)=>new T.MeshStandardMaterial({color,metalness:metal,roughness:.3,side:T.DoubleSide})
 const shade=mat(lineColors[0])
 const local=only>=0
 const includes=(i:number)=>!local||(i>=only&&i<=last)
 const left=local?stages[only].x-36:740,right=local?stages[last].x+span+36:1922
 // The two-stage view includes the first inlet. Only the central air
 // passage reaches its leading edge; the three service lines start later.
 const airStart=only===0&&last===1?740:left
 const taps=(k:number)=>ports.filter(v=>v.service===k&&includes(v.level)).map(p=>({...p,h:rails[k].bore}))
 parts[0].add(sleeve(airStart,right,14,18,taps(0),half,shade,'独立阴极供气腔'))
 if(!local)shaft(1922,1926,0,0,18,deep,36,15)
 for(const [k,t] of rails.entries()){
   id=k
   const color=lineColors[k],{theta:a,r,size}=t
   const from=local?left:stages[0].x+t.dx
   if(k){
     if(local){
       // One open-ended manifold per service, with one socket for each
       // selected stage. Keep the drill away from the angular seam.
       const barrel=sleeve(left,right,size-.65,size,taps(k).map(p=>({...p,a:180})),false,mat(color,.32),lineNames[k]+'总管')
       barrel.rotation.x=(180-a)*rad
       barrel.position.copy(P(0,r,a))
       parts[k].add(barrel)
     }else{
       shaft(from,exits.find(e=>e.service===k)!.x,r,a,size,color,22)
       shaft(from-3,from,r,a,size*.76,steel,18,size)
     }
     for(const x of local?[left+7,right-7]:[from+12,1095,1335,1575,1815,1930])ferrule(P(x,r,a),X,size,1.24)
   }
   for(const [i,s] of stages.entries()){
     if(!includes(i))continue
     const x=s.x+t.dx, rootR=s.ri-t.dx*.15, rr=rootR-8
     const ra=k?r:16.7
     stem(x,a,ra,rr,t.bore,color)
     // A sealed penetration through both walls of the long-return passage.
     stem(x,a,36,60,t.bore+1,steel)
     stem(x,a,40.3,41.85,t.bore+1.8,deep)
     stem(x,a,55.2,56.4,t.bore+1.75,deep)
     stem(x,a,42.9,54.2,t.bore+1.06,color)
     stem(x,a,60,62,t.bore+1.65,polish)
     if(k)shaft(x-4.8,x+4.8,r,a,size+.55,color,20)
     else{
       stem(x,a,17.6,20.2,t.bore+2.1,deep)
       ferrule(P(x,27.2,a),ve(a),t.bore,1.2)
     }
     ferrule(P(x,rr-2.2,a),ve(a),t.bore,.88)
     // A lined radial socket joins the utility trunk to the corner gallery.
     // Only the two supply circuits travel outward via dedicated dry inserts.
     const port=headers[k], hX=s.x+port.x, hR=s.ri-.15*port.x+port.h
     stem(x,a,rr,rootR-3,t.bore,color,20,nozzleR)
     stem(x,a,rootR-3,rootR,nozzleR+.32,steel)
     stem(x,a,rootR-3.5,rootR-2,nozzleR+.78,deep)
     if(port.h>60){
       const top=rootR+port.h,sg=Math.sign(hX-x)
       stem(x,a,rootR-3,top-7,nozzleR,color)
       line([P(x,top-7,a),P(x,top-4.8,a),P(x+sg*1.2,top-1.9,a),
           P(x+sg*3.7,top-.15*sg*3.7,a),P(hX,hR,a)],nozzleR,color,true,18)
     }else stem(x,a,rootR-3,hR,nozzleR,color)
     // This is the gas domain inside the aligned through-ports, not an
     // external tube on the inner bore. The annulus supplies all n plates.
     arc(hX,hR,0,half?180:360,port.r,color,half?156:312)
     if(half)for(const side of [0,180]){
       const c=P(hX,hR,side),Z=new T.Vector3(0,0,1)
       post(c,cylAxis(c,Z,.08),port.r,color,32)
       post(cylAxis(c,Z,.08),cylAxis(c,Z,.1),port.r*.66,deep,32)
     }
   }
 }
 if(!local){
 for(const p of exits){
   id=p.service
   const t=rails[id],{x,a}=p,d=t.size,c=lineColors[id]
   stem(x,a,t.r,id===3?106:id===1?87:81,d,c)
   stem(x,a,36,59,d+1,steel)
   for(const r of [42,55])stem(x,a,r-1,r+1,d+1.85,deep)
   stem(x,a,43,54,d+1.05,c)
   ferrule(P(x,66,a),ve(a),d,1.52)
 }
 // A warm exhaust stream washes the outside of this double-wall helical coil.
 // All four service fittings pass through the fixed barrel, upstream of the petals.
 id=4
 const liquid=lineColors[4],feed=lineColors[2],wet=lineColors[3],ret=lineColors[1],water=lineColors[5]
 for(const [a,k,h,c] of [[2,4,6.5,liquid],[6,1,3.5,ret],[-2,5,3.5,water],[-6,5,4,water]] as const){
   if(half&&a<0)continue
   id=k
   stem(1963,a,214,264,h-.8,c)
   stem(1963,a,235,244.3,h,steel,24)
   stem(1963,a,244.3,248,h+1.6,deep,24)
   stem(1963,a,248,253,h+1.15,steel,6)
   stem(1963,a,253,254.1,h+.35,polish)
   stem(1963,a,260,264,h,steel,20)
   stem(1963,a,264,264.3,h-.9,deep)
 }
 id=4
 line([P(1963,216,2),P(1963,204,2),P(1960,199,2),P(1949,192,2),P(1947,186,2),P(1947,176,2),P(1947,170,2),P(1947,166,3),P(1947,165,6)],4,liquid)
 ferrule(P(1963,210,2),ve(2),5,1.6)
 const helix=(k:number,portion:number)=>Array.from({length:145},(_,j)=>{
    const turns=k+portion*j/144
    return P(1947+7.7*turns,165,6+360*turns)
 })
 for(let j=0;j<4;j++){
   const pts=helix(j,1)
   // The section plane exposes the pickup behind the heat exchanger.
   line(half?[...pts.slice(0,70),P(1947+7.7*(j+174/360),165,180)]:pts,3.18,[liquid,'#5e64bb','#25848e','#11a473'][j],false,14)
   for(const k of (half?[18,54]:[18,54,90,126]))post(pts[k-1],pts[k],3.55,polish,18)
 }
 for(let j=0;j<(half?4:8);j++){
    const b=51+45*j
    shaft(1945,1973,160,b,1.98,deep,12)
    shaft(1945,1973,170,b,1.98,steel,12)
    for(const x of [1943.5,1974.6])stem(x,b,158.2,171.8,1.7,steel,12)
 }
 // Turn radially inward into the regulator and motive nozzle.
 line([P(1977.8,165,6),P(1978,165,10),P(1978,163,13),P(1977,157,14),P(1977,140,14)],3.18,feed)
 id=2
 stem(1977,14,133,147,6.7,steel,22)
 stem(1977,14,139,144,7.4,feed,6)
 stem(1977,14,132,134,7.6,deep,22)
 stem(1977,14,118,133,3.9,feed)
 ferrule(P(1977,122,14),ve(14),4)
 stem(1977,14,111,119,8.6,steel,24,5)
 stem(1977,14,99,111,8.6,deep,24)
 stem(1977,14,102,108,8.8,feed,24)
 stem(1977,14,92,99,4.6,steel,24,8.6)
 stem(1977,14,80,92,6.3,feed,24,4.6)
 ferrule(P(1977,80,14),ve(14),5)
 // Two separate knockout pots, with individual drain ports. Only the
 // cathode stream is released into the downstream nozzle.
 function pot(x:number,r:number,a:number,size:number,k:number){
    id=k
    const color=lineColors[k]
    shaft(x-10,x+11,r,a,size,steel,28)
    shaft(x-12,x-10,r,a,.68*size,deep,28,size)
    shaft(x+11,x+13,r,a,size,deep,28,.8*size)
    for(const dx of [-9,8])shaft(x+dx,x+dx+1.5,r,a,size+.67,polish,28)
    shaft(x-5,x+5,r,a,size+.08,color,28)
    shaft(x-1,x+1,r,a,size+.18,deep,28)
    for(let k=0;k<8;k++){
      const v=P(x+13,r,a).addScaledVector(ve(a+k*45),size*.69)
      post(v,v.clone().add(X),1.04,polish,6)
    }
 }
 pot(1965,97,49,11,1)
 line([P(1968,97,46),P(1969,98,40),P(1975,103,30),P(1977,105,21),P(1977,105,17)],3.65,ret)
 ferrule(P(1976,104,26),ve(116),3.65,.91)
 // Normally closed purge and a separate liquid leg from the anode pot.
 line([P(1976,97,49),P(1982,99,49),P(1985,107,49),P(1985,122,49),P(1985,131,48),P(1985,136,44)],2.25,ret)
 arc(1985,136,44,6,2.25,ret)
 stem(1985,6,136,190,2.25,ret)
 stem(1985,6,142,155,4.25,deep)
 stem(1985,6,147,152,5.1,warm,6)
 pot(1955,118,158,14,3)
 shaft(1967,1981,118,158,9.7,wet,24,10.4)
 shaft(1978,1988,118,158,12.4,deep,24)
 shaft(1981,1985,118,158,12.8,steel,24)
 stem(1983,158,130,135,3.9,steel,12)
 stem(1983,158,135,141,5.2,wet,12)
 shaft(1988,1997,118,158,10,wet,26,10.6)
 shaft(1997,1998,118,158,10.8,polish,26)
 shaft(1998,1998.25,118,158,9.25,'#142834',26)
 id=5
 line([P(1959,104,49),P(1959,116,49),P(1955,126,49),P(1955,131,46)],1.9,water)
 arc(1955,131,46,half?0:-2,1.9,water)
 if(!half)shaft(1955,1985,131,-2,1.9,water)
 if(!half)stem(1985,-2,131,190,1.9,water)
 line([P(1951,128,158),P(1951,134,158),P(1948,140,158),P(1948,147,155)],2.05,water)
 arc(1948,147,155,half?0:-6,2.05,water,90)
 if(!half)shaft(1948,1985,147,-6,2.05,water)
 if(!half)stem(1985,-6,147,190,2.05,water)
 for(const a of (half?[6]:[-6,-2,6])){
   id=a===6?1:5
   const c=a===6?ret:water
   line([P(1985,189,a),P(1985,198,a),P(1980,204,a),P(1968,207,a),P(1963,211,a),P(1963,215,a)],a===6?2.25:a===-2?1.9:2.05,c)
   ferrule(P(1985,181,a),ve(a),2.55,1.27)
 }
 }
 for(const [key,bufs] of batches){
   const [k,color]=key.split('/')
   const geom=mergeGeometries(bufs)
   for(const b of bufs)b.dispose()
   const m=new T.Mesh(geom,mat(color,[steel,polish,deep].includes(color)?.66:.32))
   m.name=lineNames[+k]+' · '+(color===lineColors[+k]?'管路':'接头及附件')
   parts[+k].add(m)
 }
 root.name='反应气系统总成'
 return root
}
