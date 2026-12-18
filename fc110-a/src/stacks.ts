import * as T from 'three'
import {stages} from './design'
import {headersFor,sectors,nozzleR} from './headers'
import {Surface,slotField,apertureMap,textureSpan,type V} from './plateFields'

const silver='#b7c9d2', highlights='#deeaee', graphite='#35454f', dark='#172731', steel='#748c98'
const tau=Math.PI*2
const neck=5

// Filter a single circumferential pitch when individual bevels project to
// fractions of a pixel. The two conical skins use the exact sector boundaries.
function relief(){
 const data=new Uint8Array(64*4)
 for(let j=0;j<64;j++){
   const tone=j<5||j>59?[18,32,42]:j<10?[115,137,149]:j<52?[62,82,94]:[75,96,106]
   data.set([...tone,255],j*4)
 }
 const map=new T.DataTexture(data,64,1)
 map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=true
 map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter
 map.wrapS=T.RepeatWrapping;map.needsUpdate=true
 return map
}

// All coordinates in the stack are local, x=0 at its front face. The axial
// section cuts two actual cooling rows through the full active length.
export function createStack(i:number,half:boolean) {
 const {ri,ro,n,name,holes,span,width,height,rise,outerRise,midR,innerAt,liftAt,outerLiftAt,slope}=stages[i]
 // Radii in the machining profiles use the trailing plane as their datum.
 // All offsets are radial; changing x never scales the webs or the grooves.
 const at=(x:number,r:number,t:number):V=>{
   // Offsets are measured from whichever wall the rim or skin follows.
   const local=r+(r<(ri+ro)/2?liftAt(x):outerLiftAt(x))
   return [x,local*Math.cos(t),-local*Math.sin(t)]
 }
 const h=slotField(i),{breadth,breadthAt,halfAngle,edge,rows,stations,throat}=h
 const root=new T.Group()
 root.name=name+' · 整体锥环电堆'
 root.userData={packCount:1,cellsPerPack:n,channelCountPerCell:holes,channelLength:Math.hypot(span,(rise+outerRise)/2),axialLength:span,
   nominalWidth:width,nominalHeight:height,clearAreaMm2:n*holes*width*height}
 const {cells,lands}=sectors(i)
 const fine=new Surface(),coarse=new Surface()
 const ends=[new Surface(),new Surface()],body=new Surface(),trim=new Surface(),cut=new Surface()

 // A slight two-sided rebate catches the light along each graphite plate.
 // Axial edges remain within the documented inner and outer radii.
 const ridges:[number,number,string][]=[
  [0,.36,'#10212a'],[.065,.36,'#394854'],[.112,.08,'#8b9ba4'],
  [.15,.03,'#3a4c58'],[.5,.03,'#3e505b'],[.84,.04,'#63757c'],
  [.92,.18,'#1b2a34'],[.965,.36,'#0e1f2a'],[1,.36,graphite]
 ]
 for(const {a,b,u,v} of cells){
   if(half&&a>=Math.PI-1e-8)continue
   const da=(b-a)/(v-u)
   if(da<2*halfAngle)throw Error(name+'周向排布过密')
   const theta=(f:number)=>a+(f-u)*da
   const tex=(f:number)=>.5+(f-.5)*da*midR/textureSpan
   for(const x of [0,span]){
     const end=ends[x?1:0]
     // The two half slots adjacent to the cut are modelled as open ends.
     const k=half&&u===.5?.5+halfAngle/da:u
     const j=half&&v===.5?.5-halfAngle/da:v
     const t=end.vertex(at(x,ri+edge,theta(k)),'#ffffff',tex(k),0)
     end.vertex(at(x,ri+edge,theta(j)),'#ffffff',tex(j),0)
     end.vertex(at(x,ro-edge,theta(j)),'#ffffff',tex(j),1)
     end.vertex(at(x,ro-edge,theta(k)),'#ffffff',tex(k),1)
     end.indices.push(t,t+1,t+2,t,t+2,t+3)
   }
   for(const [radius,dir] of [[ri,1],[ro,-1]]){
     const rr=radius+dir*.04
     const shade=.856+.043*Math.cos(31*a)+.105*Math.cos(94*a)+.07*Math.sin(123*a)
     const color=new T.Color().setScalar(shade).getHexString()
     const k0=coarse.vertex(at(neck,rr,a),'#'+color,u,.5)
     coarse.vertex(at(neck,rr,b),'#'+color,v,.5)
     coarse.vertex(at(span-neck,rr,b),'#'+color,v,.5)
     coarse.vertex(at(span-neck,rr,a),'#'+color,u,.5)
     coarse.indices.push(k0,k0+1,k0+2,k0,k0+2,k0+3)
     for(let k=0;k<ridges.length-1;k++){
       const [u0,y,color]=ridges[k],[u1,z]=ridges[k+1]
       if(u0<u||u1>v)continue
       const start=theta(u0),stop=theta(u1),p=radius+dir*y,q=radius+dir*z
       fine.quad(at(neck,p,start),at(neck,q,stop),at(span-neck,q,stop),at(span-neck,p,start),color)
       for(const x of [neck,span-neck]){
         const root=radius+dir*.36
         if(y<.36&&z<.36)fine.quad(at(x,p,start),at(x,q,stop),at(x,root,stop),at(x,root,start),dark)
         else if(y<.36||z<.36){
           const j=fine.vertex(at(x,p,start),dark)
           fine.vertex(at(x,q,stop),dark)
           fine.vertex(at(x,root,y<.36?start:stop),dark)
           fine.indices.push(j,j+1,j+2)
         }
       }
     }
   }
 }

 // Solid service keys bridge the four radial connections without consuming a
 // single cooling row. Their inner ends include actual circular socket openings.
 for(const {a,b,tap} of lands) {
   for(const x of [0,span])for(let j=0;j<6;j++){
     const l=a+j*(b-a)/6,u=a+(j+1)*(b-a)/6
     body.quad(at(x,ri+edge,l),at(x,ri+edge,u),at(x,ro-edge,u),at(x,ro-edge,l),j===0||j===5?steel:graphite)
   }
   for(let j=0;j<8;j++){
     const l=a+j*(b-a)/8,u=a+(j+1)*(b-a)/8,y=ro-.36
     body.quad(at(neck,y,l),at(neck,y,u),at(span-neck,y,u),at(span-neck,y,l),j===0||j===7?dark:j===1||j===6?'#758791':'#526570')
   }
   const y=ri+.36,mid=(a+b)/2,hw=(b-a)/2
   // Develop the key using the true transverse distance to the tap axis.
   // Its two ends have different tangential widths; the socket is a circle.
   const rim=(x:number,z:number)=>at(x,y,mid+Math.asin(z/(y+liftAt(x))))
   const v=(x:number,z:number)=>new T.Vector2(x,z)
   const top=(x:number)=>(y+liftAt(x))*Math.sin(hw)
   const last=span-neck
   const site=[v(neck,-top(neck)),v(last,-top(last)),v(last,top(last)),v(neck,top(neck))]
   const socket=nozzleR+.33
   const circle=(j:number,d:number)=>v(tap+d*Math.cos(j*tau/32),d*Math.sin(j*tau/32))
   const bore=Array.from({length:32},(_,j)=>circle(j,socket+.32))
   const triangles=T.ShapeUtils.triangulateShape(site,[bore])
   const verts=[...site,...bore].map(p=>body.vertex(rim(p.x,p.y),'#556872'))
   for(const tri of triangles)body.indices.push(...tri.map(j=>verts[j]))
   for(let j=0;j<32;j++){
     const f=(k:number,d:number)=>{const p=circle(k,d);return rim(p.x,p.y)}
     trim.quad(f(j,socket),f(j+1,socket),f(j+1,socket+.32),f(j,socket+.32),silver)
   }
 }
 // Narrow silver end retainers with rolled inner/outer lips, dark rebates and
 // a bright machined shoulder, entirely inside the specified stack envelope.
 const profile:[number,number,string][]=[
    [0,edge,steel],[0,.65,highlights],[.53,0,silver],[1.25,0,'#92a8b1'],
    [1.76,0,'#4b626f'],[1.96,.17,'#142c3a'],[2.45,.17,'#bdcbd2'],
    [2.65,0,'#aabec7'],[4.12,0,'#c8d8de'],[4.35,.18,'#435b65'],
    [4.53,.18,'#1d333f'],[neck,.36,graphite]
 ]
 for(const [radius,dir] of [[ri,1],[ro,-1]])for(const back of [true,false]){
   const X=(x:number)=>back?span-x:x
   for(let j=0;j<profile.length-1;j++){
     const [x,y,col]=profile[j],[xx,yy]=profile[j+1]
     let t=-1
     for(let k=0;k<=(half?120:240);k++){
       const a=k*tau/240,now=trim.vertex(at(X(x),radius+dir*y,a),col)
       trim.vertex(at(X(xx),radius+dir*yy,a),col)
       if(k)trim.indices.push(t,t+1,now+1,t,now+1,now)
       t=now
     }
   }
 }
 if(half) for(const sign of [-1,1]){
   const p=(x:number,d:number,a=0):V=>{
     const local=innerAt(x)+d
     return [x,sign*local*Math.cos(a),-local*Math.sin(a)]
   }
   // Open each axial groove, exposing the two radial walls and dark graphite
   // floor. The open ends join the perforated faces without an end cap.
   for(let k=0;k<stations.length-1;k++){
     const x=stations[k],xx=stations[k+1]
     const q=(x:number,u:number,a=0)=>p(x,throat(x,u),a)
     let prev=0
     for(const {low,high} of rows){
       cut.quad(q(x,prev),q(xx,prev),q(xx,low),q(x,low),'#718791','#a2b3ba')
       cut.quad(q(x,low),q(xx,low),q(xx,low,halfAngle),q(x,low,halfAngle),'#687e89','#253843')
       cut.quad(q(x,high),q(xx,high),q(xx,high,halfAngle),q(x,high,halfAngle),'#9aafb7','#21343d')
       cut.quad(q(x,low,halfAngle),q(xx,low,halfAngle),q(xx,high,halfAngle),q(x,high,halfAngle),'#11212a','#182935')
       prev=high
     }
     cut.quad(q(x,prev),q(xx,prev),q(xx,1),q(x,1),steel)
   }
   for(const x of [0,span]){
     let prev=0
     for(const {low,high} of [...rows,{low:1,high:1}]){
       const a=throat(x,prev),b=throat(x,low)
       cut.quad(p(x,a),p(x,b),p(x,b,halfAngle),p(x,a,halfAngle),steel)
       prev=high
     }
   }
   // The four annular headers sit only in the relieved margins. Small polished
   // liners stay visible when the reaction-gas overlay is switched off.
   for(const outer of [false,true]){
     const V2=(x:number,d:number)=>new T.Vector2(x,outer?breadthAt(x)-d:d)
     const polygon=(g:Surface,profile:T.Vector2[],holes:T.Vector2[][],col:string)=>{
       const triangles=T.ShapeUtils.triangulateShape(profile,holes)
       const points=[...profile,...holes.flat()].map(u=>g.vertex(p(u.x,u.y),col))
       for(const tri of triangles)g.indices.push(...tri.map(j=>points[j]))
     }
     for(const back of [true,false]){
       const X=(t:number)=>back?span-t:t
       const lip=profile.map(([x,z])=>V2(X(x),z))
       const cap=stations.filter(x=>x>0&&x<=neck).reverse().map(x=>V2(X(x),h.land(x)))
       polygon(trim,[...lip,...cap],[],silver)
     }
     const outline=[V2(neck,.36),V2(neck,.03),V2(span-neck,.03),V2(span-neck,.36),
       ...stations.filter(x=>x>=neck&&x<=span-neck).reverse().map(x=>V2(x,h.land(x)))]
     const openings:T.Vector2[][]=[]
     for(const c of headersFor(i).filter(t=>(t.h>breadth/2)===outer)){
       // Cancel the conical lift across the aperture itself. The gallery and
       // its seat then have the same circular section in the global XY plane.
       // Header h is specified at the rear plane. Preserve its distance from
       // the corresponding wall at the port's own station.
       const centerHeight=c.h+(outer?breadthAt(c.x)-breadth:0)
       const circle=(k:number,r:number)=>{
         const t=tau*k/40, dx=r*Math.cos(t)
         return new T.Vector2(c.x+dx,centerHeight+r*Math.sin(t)+dx*slope)
       }
       openings.push(Array.from({length:40},(_,j)=>circle(j,c.r+.53)))
       const pt=(j:number,d:number,z=0):V=>{const w=circle(j,d);return [w.x,(innerAt(w.x)+w.y)*sign,z]}
       for(let j=0;j<40;j++){
         const a=c.r+.04
         trim.quad(pt(j,a),pt(j+1,a),pt(j+1,a+.28),pt(j,a+.28),highlights)
         trim.quad(pt(j,a+.28),pt(j+1,a+.28),pt(j+1,c.r+.53),pt(j,c.r+.53),dark)
         cut.quad(pt(j,a),pt(j+1,a),pt(j+1,a,-3),pt(j,a,-3),steel,dark)
         const idx=cut.vertex(pt(j,a,-3),dark)
         cut.vertex(pt(j+1,a,-3),dark);cut.vertex(pt(0,0,-3),dark);cut.indices.push(idx,idx+1,idx+2)
       }
     }
     polygon(cut,outline,openings,graphite)
   }
 }
 trim.add(root,'内外圈端部压环与倒角',.72,.29)
 body.add(root,'独立管座',.43,.38)
 const bevels=fine.add(root,'石墨叠片倒角',.43,.38)
 const filtered=coarse.add(root,'周向叠片远景',.40,.43,relief())
 filtered.visible=false
 ends[0].add(root,'前端面 · '+holes+' 排冷却孔',.30,.46,apertureMap(i,0))
 ends[1].add(root,'后端面 · '+holes+' 排冷却孔',.30,.46,apertureMap(i,span))
 if(half)cut.add(root,'轴向半剖 · 沿母线贯通冷却流道',.25,.45)
 return Object.assign(root,{setScaleDetail(pxPerMM:number){
    bevels.visible=pxPerMM*(ro+outerRise*.5)*tau*.95/n>6
    filtered.visible=!bevels.visible
 }})
}
