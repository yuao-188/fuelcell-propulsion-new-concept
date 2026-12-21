import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {headers,headersFor,nozzleR,keyDepth} from './headers'
import {base,stages,tail,compressor,serviceR,serviceWall,splitter} from './design'
import {sleeve,point as P,ports,rails,railsFor,rad,compactOffset,endOffset,sleeveBlend} from './penetrations'

export const lineColors=[...headers.map(t=>t.color),'#7557bd','#4d789e']
export const lineNames=[...headers.map(t=>t.name),'液氢预热','独立排水']
// The same coordinates are used to drill the centerbody and the short exhaust duct.
export const coreExits=[{x:tail+25,a:14,h:5.8},{x:tail+132,a:158,h:9.2}]
export const inletPorts=[{x:tail+66,a:15,h:6.6}]
const X=new T.Vector3(1,0,0),Y=new T.Vector3(0,1,0),Z=new T.Vector3(0,0,1)
const steel='#9badba',polish='#dae4e9',deep='#344c5f',warm='#ca9254',voidColor='#132a39'
const ve=(a:number)=>P(0,1,a)
type V=T.Vector3
const along=(p:V,v:V,d:number)=>p.clone().addScaledVector(v,d)
const [air,ret,feed,wet,liquid,water]=lineColors

// The compressor collector ends on the Ø36 cathode tube. There is no
// second bellmouth in the space now occupied by the compressor.
export function intakeConnection(half:boolean){
 const g=new T.Group()
 const blue=new T.MeshStandardMaterial({color:air,metalness:.54,roughness:.31,side:T.DoubleSide})
 g.add(sleeve(compressor.exit,stages[0].x,14,18,[],half,blue,'阴极进气管前段'))
 return g
}

// -2 isolates the aft apparatus. -3 includes stage four and its feeds.
// The optional wholeRings leaves the gas path intact on a sectioned stack.
export function circuit(half:boolean,only=-1,last=only,wholeRings=false,bounded=false){
 const root=new T.Group(), parts=Array.from({length:6},(_,i)=>{const m=new T.Group();m.name=lineNames[i];root.add(m);return m})
 const batches=new Map<string,T.BufferGeometry[]>()
 let id=0
 function add(g:T.BufferGeometry,c:string){
   const key=id+'/'+c
   if(!batches.has(key))batches.set(key,[])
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
 const stem=(x:number,a:number,start:number,end:number,r:number,c:string,n=18,r2=r)=>post(P(x,start,a),P(x,end,a),r,c,n,r2)
 const shaft=(start:number,end:number,r:number,a:number,d:number,c:string,n=18,d2=d)=>post(P(start,r,a),P(end,r,a),d,c,n,d2)
 function ferrule(p:V,d:V,r:number,w=1,c=steel){
   for(const [u,v,m,color,n] of [[-2.35,-1.45,1.14,deep,16],[-1.45,.95,1.35,c,6],[.95,1.5,1.15,polish,16],[1.5,2.25,1.13,deep,16]] as const)
     post(along(p,d,u*w),along(p,d,v*w),m*r,color,n)
 }
 function line(pts:V[],r:number,c:string,n=16){
   const path=new T.CatmullRomCurve3(pts,false,'centripetal')
   add(new T.TubeGeometry(path,Math.max(24,pts.length*6),r,n,false),c)
 }
 // Rings are generated analytically in the YZ plane. A cut face shows the
 // passage bore, including the four corner galleries, rather than a flat cap.
 function ring(x:number,r:number,d:number,c:string,cut:boolean,n=240){
   const g=new T.TorusGeometry(r,d,14,cut?n/2:n,cut?Math.PI:2*Math.PI)
   g.applyMatrix4(new T.Matrix4().makeBasis(Y,Z.clone().negate(),X.clone().negate())).translate(x,0,0)
   add(g,c)
   if(cut)for(const a of [0,180]){
     const p=along(P(x,r,a),Z,-.11)
     post(p,along(p,Z,.04),d,polish,24)
     post(along(p,Z,.04),along(p,Z,.08),d*.84,c,24)
     post(along(p,Z,.08),along(p,Z,.11),d*.64,voidColor,24)
   }
 }
 function mat(color:string,metal=.37){
   const result=new T.MeshStandardMaterial({color,metalness:metal,roughness:.29,side:T.DoubleSide})
   result.userData.keepColor=true
   return result
 }
 const local=only>=0, aft=only===-2, lastStack=only===-3, cut=half&&!wholeRings
 const includes=(i:number)=>lastStack?i===3:!aft&&(!local||(i>=only&&i<=last))
 const pad=bounded?0:36
 const left=local?Math.max(compressor.exit,stages[only].x-pad):aft?tail-20:lastStack?stages[3].x:base
 const right=local?stages[last].end+pad:tail-35
 const taps=(k:number)=>ports.filter(v=>v.service===k&&includes(v.level)).map(p=>({...p,h:rails[k].bore}))
 if(!aft){
   const intake=(!local&&!lastStack)||(only===0&&last===1)
   parts[0].add(sleeve(intake?compressor.exit:left,right,14,18,taps(0),cut,mat(air),'独立阴极供气腔'))
   if(!local){
     // Section the dead-end plug with the cathode tube, including its
     // chamfer. It must not obscure the neighbouring bypass in side view.
     for(const [l,h,ro,r1,c] of [[right,right+1,18.3,18.3,polish],[right+1,right+4,18.3,14.4,deep]] as const){
       if(!cut){shaft(l,h,0,0,ro,c,36,r1);continue}
       const plug=new T.CylinderGeometry(r1,ro,h-l,36,1,false,Math.PI/2,Math.PI)
       add(plug.rotateZ(-Math.PI/2).translate((h+l)*.5,0,0),c)
       const face=new T.Shape([new T.Vector2(l,-ro),new T.Vector2(l,ro),new T.Vector2(h,r1),new T.Vector2(h,-r1)])
       add(new T.ShapeGeometry(face),c)
     }
   }
 }
 // Support each interstage run at a clear station between branch groups.
 // The cathode coupling is bored through. Each service clamp has its own
 // curved foot against the inner surface of the reduced service barrel.
 const joints=stages.slice(1).flatMap((st,j)=>includes(j)&&includes(j+1)?[st.start+st.pack*.55]:[])
 function fittings(k:number,x:number){
   const {theta:a,size}=rails[k],r=compactOffset
   if(!k){
     for(const [u,v,r0,r1,c] of [
       [-6.5,-.65,18,19.8,steel],[-.65,.65,18,20.1,deep],[.65,6.5,18,19.8,steel],
       [-5,-3.8,19.8,20.65,polish],[3.8,5,19.8,20.65,polish]
     ] as const)parts[k].add(sleeve(x+u,x+v,r0,r1,[],cut,mat(c,.78),'阴极主管接头与密封带'))
     return
   }
   const bands=[
     [-4.8,4.8,size,size+.85,deep],[-3.8,3.8,size+.85,size+1.9,steel],
     [-3.6,-2.55,size+1.9,size+2.2,polish],[2.55,3.6,size+1.9,size+2.2,polish]
   ] as const
   for(const [u,v,ri,ro,c] of bands){
     const clip=sleeve(x+u,x+v,ri,ro,[],false,mat(c,.71),'管路鞍形卡箍')
     clip.position.copy(P(0,r,a));parts[k].add(clip)
   }
   // Extrude a saddle with both mating radii instead of extending a
   // support pin through the pipe. Local coordinates are axial/radial.
   const innerR=serviceR-serviceWall, pad=innerR-3.5
   const bracket=(start:number,end:number,width:number,foot:boolean)=>{
     const shape=new T.Shape()
     for(let j=0;j<=18;j++){
       const u=j/9-1,z=u*width
       const y=foot?pad:r+Math.sqrt((size+1.9)**2-z*z)
       if(!j)shape.moveTo(y,z);else shape.lineTo(y,z)
     }
     for(let j=18;j>=0;j--){
       const z=(j/9-1)*width
       shape.lineTo(foot?Math.sqrt(innerR**2-z*z):pad,z)
     }
     shape.closePath()
     const g=new T.ExtrudeGeometry(shape,{depth:end-start,bevelEnabled:false})
     g.applyMatrix4(new T.Matrix4().makeBasis(Y,Z,X)).rotateX(-a*rad).translate(x+start,0,0)
     g.setIndex(Array.from({length:g.getAttribute('position').count},(_,i)=>i))
     add(g,foot?deep:steel)
   }
   bracket(-2.55,2.55,2.85,false)
   bracket(-7,7,4.7,true)
   for(const side of [-1,1]){
     stem(x+side*4.95,a,pad-.45,pad,1.85,polish,16)
     stem(x+side*4.95,a,pad-1.77,pad-.45,1.48,steel,6)
   }
 }
 // Sweep the bored tubes through true, tangent S-bends. The end axes
 // match the fixed injector and drums without moving any stack take-offs.
 function mainRun(k:number,from:number,to:number,c:string){
   const {theta:a,size}=rails[k],ri=size-.66,material=mat(c)
   const {neck,reduced}=sleeveBlend
   const outStart=tail-6,outEnd=tail+[0,31,9,28][k]
   const holes=taps(k).map(p=>({...p,a:180}))
   const straight=(start:number,end:number,r:number)=>{
     const lo=Math.max(from,start),hi=Math.min(to,end)
     if(hi<=lo)return
     const tube=sleeve(lo,hi,ri,size,holes,false,material,lineNames[k]+'总管')
     tube.rotation.x=(180-a)*rad
     tube.position.copy(P(0,r,a))
     parts[k].add(tube)
   }
   const bend=(start:number,end:number,r0:number,r1:number)=>{
     if(end<=from||start>=to)return
     const step=(end-start)/3
     const curve=new T.CubicBezierCurve3(P(start,r0,a),P(start+step,r0,a),P(end-step,r1,a),P(end,r1,a))
     for(const r of [ri,size]){
       const elbow=new T.Mesh(new T.TubeGeometry(curve,32,r,48,false),material)
       elbow.name=lineNames[k]+'轴向偏移弯管'
       parts[k].add(elbow)
     }
   }
   straight(from,neck,endOffset)
   bend(neck,reduced,endOffset,compactOffset)
   // Isolated stacks and the mixer close-ups terminate at a section
   // plane. Only a complete aft assembly includes the return S-bend.
   straight(reduced,local?to:outStart,compactOffset)
   if(!local){
     bend(outStart,outEnd,compactOffset,endOffset)
     straight(outEnd,to,endOffset)
   }
 }
 for(const [k,t] of rails.entries()){
   id=k
   for(const x of joints)fittings(k,x)
   const color=lineColors[k],{theta:a,size}=t
   if(k){
     const first=ports.find(p=>p.service===k)!.x
     const from=local||aft||lastStack?left:first-8
     const to=local?right:tail+[0,57,12,46][k]
     mainRun(k,from,to,color)
     if(!local&&!lastStack&&!aft)shaft(from-2,from,endOffset,a,size*.84,steel,20,size)
     // Keep the coupling outside the footprint of the last radial branch.
     if(local&&!bounded){
       for(const [x,i] of [[left+7,only],[right-7,last]])ferrule(P(x,railsFor(i)[k].r,a),X,size,1.42)
     }else if(!local&&!aft){
       for(const [i,s] of stages.entries())if(includes(i))
         ferrule(P(s.x+s.span/2,railsFor(i)[k].r,a),X,size,1.42)
       ferrule(P(tail-39,compactOffset,a),X,size,1.42)
     }
   }
   for(const [i,s] of stages.entries()){
     if(!includes(i))continue
     const port=headersFor(i)[k], x=ports.find(p=>p.level===i&&p.service===k)!.x
     // A radial drill and its corner header can lie 12 mm apart axially.
     // Header heights use the aft section as their datum. Preserve each
     // gallery's setback from its own wall as the two cone angles diverge.
     const aftWidth=s.ro-s.ri, outer=port.h>aftWidth/2
     const headerAt=(u:number)=>outer?s.outerAt(u)-(aftWidth-port.h):s.innerAt(u)+port.h
     const rootR=s.innerAt(x-s.x), hX=s.x+port.x, hR=headerAt(port.x)
     const r=railsFor(i)[k].r, shift=i?endOffset-compactOffset:0
     const ra=k?r+size-.66:17.4,transition=57-shift
     stem(x,a,ra,transition,t.bore,color)
     if(k){
       // The tee reinforcement has the same radial bore as its trunk.
       const cuff=sleeve(x-4.65,x+4.65,size,size+.52,[{x,h:t.bore,a:180}],false,mat(color),'支管开孔加强套')
       cuff.rotation.x=(180-a)*rad
       cuff.position.copy(P(0,r,a))
       parts[k].add(cuff)
     }else stem(x,a,17.7,21.5,t.bore+2,deep)
     ferrule(P(x,54-shift,a),ve(a),t.bore,i?.9:1.02)
     // Every sealed feedthrough shares the local centre-body wall datum.
     const barrel=i?serviceR:x>s.x+s.span/2?splitter.barrelR:70
     stem(x,a,transition,barrel-4,t.bore,color,20,nozzleR)
     stem(x,a,barrel-4.3,barrel+.45,t.bore+.94,steel)
     stem(x,a,barrel-5.9,barrel-3.7,t.bore+1.7,deep)
     stem(x,a,barrel+.05,barrel+1.35,t.bore+1.85,polish)
     const seat=rootR-(i===0?2.8:1.8)
     stem(x,a,barrel+1.35,seat,nozzleR,color)
     if(i===0){
       ferrule(P(x,(barrel+1.35+seat)/2,a),ve(a),nozzleR,1.1)
       // A gland spans the 2 mm tapered return sleeve below the stack.
       stem(x,a,seat,rootR-.50,t.bore+.88,steel,32)
       stem(x,a,seat-.85,seat,t.bore+1.28,deep,32)
     }
     // Reach the recessed socket (+0.36 mm) even on the uphill edge.
     const shoulder=rootR+keyDepth+(nozzleR+.28)*s.slope+.10
     stem(x,a,i===0?rootR-.50:seat,shoulder,nozzleR+.28,steel,32)
     if(outer){
       const sg=Math.sign(hX-x)
       const at=(dx:number,depth:number)=>{
         const px=x+sg*dx
         return P(px,headerAt(px-s.x)-depth,a)
       }
       stem(x,a,shoulder,headerAt(x-s.x)-7,nozzleR,color)
       line([at(0,7),at(0,4),at(1.3,1.4),at(4,0),P(hX,hR,a)],nozzleR,color)
     }else stem(x,a,shoulder,hR,nozzleR,color)
     ring(hX,hR,port.r,color,cut,384)
   }
 }

 if(!local){
   id=4
   const ductR=stages[stages.length-1].ro, skinR=ductR+6
   const coldBank=inletPorts[0].x,hotBank=coreExits[0].x,outerR=ductR-12,innerR=81
   // Preserve header-to-hoop socket clearance at both edges. Only the
   // radial pitch changes; both tiers, their twelve feeds and bores stay put.
   const firstR=innerR+15, pitch=(outerR-16-firstR)/7
   const hoopR=(j:number)=>firstR+j*pitch
   // One outer LH2 distributor, one inner GH2 collector. The radial manifolds
   // alternate in azimuth. Adjacent 30-degree bays are fed in parallel.
   ring(coldBank,outerR,5.6,liquid,half,336)
   ring(hotBank,innerR,5.4,feed,half)
   // Eight interleaved hoops in two axial planes keep a clear frontal pitch.
   const shades=['#278c84','#537c9e','#348e99','#636bb6','#5082ae','#6961b7','#6678b4','#7959bb']
   for(let j=0;j<8;j++)ring(j%2?coldBank:hotBank,hoopR(j),2.65,shades[j],half,288)
   for(let j=0;j<(half?6:12);j++){
     const a=15+30*j, isCold=(j%2===0)
     const anchor=isCold?outerR:innerR, color=isCold?liquid:feed
     // Paired legs meet through a short axial bridge at the feed/return ring.
     shaft(hotBank,coldBank,anchor,a,4.12,color)
     ferrule(P((hotBank+coldBank)/2,anchor,a),X,4.12,1.5)
     for(const [side,x] of [hotBank,coldBank].entries()){
       const low=hoopR(side),high=hoopR(side+6)
       const tip=(isCold?low-3:high+3)
       stem(x,a,anchor,tip,3.72,color)
       stem(x,a,tip,tip+(isCold?-1:1),3.75,steel,16,3.26)
       const pinch=anchor+(isCold?-8:8)
       ferrule(P(x,pinch,a),ve(a),3.72,.94)
       for(let u=0;u<4;u++){
         const branch=hoopR(side+2*u)
         stem(x,a,branch-3.5,branch+3.5,4.18,color)
         for(const delta of [-3.55,3.05])stem(x,a,branch+delta,branch+delta+.58,4.31,steel)
       }
     }
     // The blind ends of each axial jumper have machined bosses.
     const x=isCold?hotBank:coldBank,sg=isCold?-1:1
     shaft(x-3,x+3,anchor,a,4.62,color,18)
     shaft(x+3*sg,x+4*sg,anchor,a,4.2,polish)
     shaft(x+4*sg,x+4.6*sg,anchor,a,3.4,deep,6)
   }
   // Vacuum-jacketed inlet passing through the short exhaust duct into the outer header.
   const {x:inlet,a:clock}=inletPorts[0]
   stem(inlet,clock,outerR,skinR+15,4.35,liquid)
   stem(inlet,clock,ductR-6,skinR+.8,6.42,steel,24)
   stem(inlet,clock,ductR-5,ductR-2,7.8,deep)
   stem(inlet,clock,ductR,skinR,6.52,liquid)
   stem(inlet,clock,skinR,skinR+2,8.9,deep,26)
   stem(inlet,clock,skinR+2,skinR+7,8.1,polish,6)
   stem(inlet,clock,skinR+12.6,skinR+15,5,steel,22)
   stem(inlet,clock,skinR+15,skinR+15.15,3.55,voidColor)
   // Collected gas discharges into the pressure reducer and motive injector.
   const {x:outlet,a:feedAngle}=coreExits[0]
   stem(outlet,feedAngle,innerR,43,4.42,feed)
   stem(outlet,feedAngle,65.7,71.3,5.74,polish)
   stem(outlet,feedAngle,70.9,73.8,6.74,deep,6)
   stem(outlet,feedAngle,57.4,65.7,7.5,steel,24)
   stem(outlet,feedAngle,58.7,62.7,7.85,feed,24)
   stem(outlet,feedAngle,51.2,57.4,4.5,steel,22,7.5)
   id=2
   shaft(tail+12,tail+21,43,feedAngle,4.25,steel,20,7.62)
   shaft(tail+21,tail+37,43,feedAngle,7.62,deep,24)
   shaft(tail+23,tail+32,43,feedAngle,7.76,feed,24)
   shaft(tail+37,tail+42,43,feedAngle,7.62,steel,22,4)
   ferrule(P(tail+13,43,feedAngle),X,4.1,1.1)

   // Knockout drums sit entirely inside the centerbody. Their two liquid
   // outlets and the normally closed anode purge terminate on separate unions.
   function pot(dx:number,r:number,a:number,size:number,k:number){
     id=k
     const x=tail+dx,c=lineColors[k]
     shaft(x-19,x-13,r,a,rails[k].size,steel,24,size)
     shaft(x-13,x+12,r,a,size,steel,32)
     shaft(x+12,x+16,r,a,size,deep,32,size*.76)
     for(const ax of [-13,10.3])shaft(x+ax,x+ax+2,r,a,size+.87,polish,28)
     shaft(x-7,x+6,r,a,size+.14,c,28)
     shaft(x-2,x+1,r,a,size+.28,deep,28)
     for(let j=0;j<8;j++){
       const p=P(x+16,r,a).addScaledVector(ve(a+j*45),size*.62)
       post(p,along(p,X,1.13),1.05,polish,6)
     }
   }
   pot(76,43,49,11.2,1)
   // Dry anode gas returns to the injector on the supply line.
   line([P(tail+92,43,49),P(tail+102,43,49),P(tail+108,43,44),P(tail+110,43,32),
         P(tail+108,43,20),P(tail+102,43,14),P(tail+70,43,14),P(tail+42,43,14)],3.55,ret)
   ferrule(P(tail+68,43,14),X,3.55,1.4)
   shaft(tail+100,tail+184,43,49,2.4,ret)
   shaft(tail+125,tail+140,43,49,5.65,deep)
   shaft(tail+128,tail+136,43,49,6.2,warm,6)
   pot(65,43,158,14.65,3)
   line([P(tail+81,43,158),P(tail+103,43,158),P(tail+118,43,158),P(tail+127,46,158),
         P(tail+131,53,158),P(tail+132,63,158),P(tail+132,80,158),
         P(tail+135,91,158),P(tail+142,98,158),P(tail+156,100,158)],8.1,wet,24)
   stem(tail+132,158,65,71,9.1,steel,24)
   stem(tail+132,158,70.6,73.5,10.42,deep,24)
   shaft(tail+153,tail+170,100,158,8.45,wet,24,10)
   shaft(tail+156,tail+161,100,158,10.9,deep,24)
   shaft(tail+158,tail+159.1,100,158,11.24,steel,24)
   shaft(tail+170,tail+171,100,158,10.26,polish,24)
   shaft(tail+171,tail+171.15,100,158,8.25,voidColor,24)
   id=5
   for(const [dx,a,target,r] of [[75,49,66,54],[64,158,138,56]]){
     const x=tail+dx
     line([P(x,43,a),P(x,48,(a+target)/2),P(x+1,r-2,target),P(x+6,r,target),P(x+12,r,target)],2.07,water)
     shaft(x+12,tail+184,r,target,2.07,water)
     ferrule(P(x+16,r,target),X,2.07,1.22)
   }
   for(const [a,r,s,k] of [[49,43,2.4,1],[66,54,2.07,5],[138,56,2.07,5]]){
     id=k
     ferrule(P(tail+177,r,a),X,s,1.58)
     shaft(tail+180,tail+184,r,a,s*1.68,steel,6)
     shaft(tail+184,tail+184.3,r,a,s*1.2,deep)
   }
 }
 for(const [key,bufs] of batches){
   const [k,color]=key.split('/')
   const geom=mergeGeometries(bufs)
   for(const b of bufs)b.dispose()
   const m=new T.Mesh(geom,mat(color,[steel,polish,deep].includes(color)?.66:.34))
   m.name=lineNames[+k]+' · '+(color===lineColors[+k]?'管路':'接头及附件')
   parts[+k].add(m)
 }
 root.name='FC110 反应气系统'
 return root
}
