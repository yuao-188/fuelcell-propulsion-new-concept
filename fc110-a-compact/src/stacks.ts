import * as T from 'three'
import {stages,clampRise,wrap,retainer,screwTilt} from './design'
import {headersFor,sectors,keyDepth,socketR,socketLipR} from './headers'
import {Surface,slotField,apertureMap,sectionMap,textureSpan,type V} from './plateFields'

const silver='#b7c9d2', highlights='#deeaee', graphite='#35454f', dark='#172731', steel='#748c98'
const tau=Math.PI*2
const neck=9.5
const screwCount=retainer.count, divisions=5*screwCount, seatX=retainer.offset
const landHeight=(rear:boolean,slope:number)=>rear?wrap-1.5-slope*seatX:clampRise-.35

// Each screw bears on the middle of a single, flat facet. Both end rows
// share the same head, washer and blind hex socket in one draw call.
function retainers(parent:T.Group,stage:typeof stages[number],half:boolean){
 const {outerAt,slope,span}=stage
 const detail=new Surface(), sides=18
 const point=(j:number,r:number,y:number,hex=false):V=>{
   const a=tau*j/sides
   if(hex)r*=Math.cos(Math.PI/6)/Math.cos((j%3-1.5)*tau/sides)
   return [r*Math.cos(a),y,r*Math.sin(a)]
 }
 const section:[number,number,string,boolean?][]=[
   [2.58,0,dark],[2.58,.14,steel],[2.43,.28,'#526471'],[2.03,.28,steel],
   [2.03,1.05,highlights],[retainer.capRadius,retainer.capHeight,'#d9e4e9'],[1.12,retainer.capHeight,steel,true],
   [.96,1.12,'#243745',true],[.96,.49,'#0b1821',true]
 ]
 for(let j=0;j<sides;j++){
   for(let k=1;k<section.length;k++){
     const [a,h,c,hex]=section[k-1],[b,v,,shape]=section[k]
     detail.quad(point(j,a,h,hex),point(j,b,v,shape),
       point(j+1,b,v,shape),point(j+1,a,h,hex),c)
   }
   const q=detail.vertex(point(j,.96,.49,true),'#0b1821')
   detail.vertex(point(j+1,.96,.49,true),'#0b1821');detail.vertex([0,.49,0],'#0b1821')
   detail.indices.push(q,q+1,q+2)
 }
 const source=detail.add(new T.Group(),'内六角压紧螺钉与垫圈',.69,.28)
 const n=half?screwCount/2:screwCount
 const bolts=new T.InstancedMesh(source.geometry,source.material,2*n)
 bolts.name=source.name
 const mat=new T.Matrix4()
 // Across one flat the slope is reduced by the apothem factor. Set the
 // washer normal to this plane, not to a cylindrical approximation.
 const apothem=Math.cos(Math.PI/divisions)
 const tilt=new T.Matrix4().makeRotationZ(-screwTilt)
 for(const back of [false,true]){
   const x=back?span-seatX:seatX
   const r=(outerAt(x)+landHeight(back,slope))*apothem
   for(let k=0;k<n;k++){
     const a=-(k+.5)*tau/screwCount
     mat.makeRotationX(a).multiply(tilt).setPosition(x,r*Math.cos(a),r*Math.sin(a))
     bolts.setMatrixAt((back?n:0)+k,mat)
   }
 }
 parent.add(bolts)
}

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
 const {ri,ro,n,name,holes,outletHoles,span,width,height,slope,liftAt,innerAt,frontRo}=stages[i]
 // Section profiles are dimensioned relative to the rear annulus. Translate
 // every axial station radially, keeping the full radial plate width.
 const at=(x:number,r:number,t:number):V=>{
   const radius=r+liftAt(x)
   return [x,radius*Math.cos(t),-radius*Math.sin(t)]
 }
 const h=slotField(i),{breadth,halfAngleAt,edge,stations}=h
 const root=new T.Group()
 root.name=name+' · 圆台环形电堆'
 root.userData={packCount:1,cellsPerPack:n,channelCountPerCell:holes,outletChannelsPerCell:outletHoles,
   splitAt:h.split,axialLength:span,nominalWidth:width,outletWidth:width/2,nominalHeight:height,
   clearAreaMm2:n*holes*width*height}
 const {cells,lands}=sectors(i)
 const fine=new Surface(),coarse=new Surface()
 const grooves=new Surface(),plane=new Surface(),closedEnds=[new Surface(),new Surface()]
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
   if(da<2*halfAngleAt(span))throw Error(name+'周向排布过密')
   const theta=(f:number)=>a+(f-u)*da
   for(const x of [0,span]){
     const halfAngle=halfAngleAt(x)
     const tex=(f:number)=>.5+(f-.5)*da*(innerAt(x)+breadth/2)/textureSpan
     const end=ends[x?1:0],count=x?outletHoles:holes
     // The two half slots adjacent to the cut are modelled as open ends.
     const k=half&&u===.5?.5+halfAngle/da:u
     const j=half&&v===.5?.5-halfAngle/da:v
     const t=end.vertex(at(x,ri+edge,theta(k)),'#ffffff',tex(k),0)
     end.vertex(at(x,ri+edge,theta(j)),'#ffffff',tex(j),0)
     end.vertex(at(x,ro-edge,theta(j)),'#ffffff',tex(j),count)
     end.vertex(at(x,ro-edge,theta(k)),'#ffffff',tex(k),count)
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
   const y=ri+keyDepth,mid=(a+b)/2,hw=(b-a)/2
   // Develop the key using the true transverse distance to the tap axis.
   // Each socket is circular in the transverse plane.
   const rim=(x:number,z:number)=>at(x,y,mid+Math.asin(z/(innerAt(x)+keyDepth)))
   const v=(x:number,z:number)=>new T.Vector2(x,z)
   const top=(x:number)=>(innerAt(x)+keyDepth)*Math.sin(hw)
   const last=span-neck
   const site=[v(neck,-top(neck)),v(last,-top(last)),v(last,top(last)),v(neck,top(neck))]
   const circle=(j:number,d:number)=>v(tap+d*Math.cos(j*tau/32),d*Math.sin(j*tau/32))
   const bore=Array.from({length:32},(_,j)=>circle(j,socketLipR))
   const triangles=T.ShapeUtils.triangulateShape(site,[bore])
   const verts=[...site,...bore].map(p=>body.vertex(rim(p.x,p.y),'#556872'))
   for(const tri of triangles)body.indices.push(...tri.map(j=>verts[j]))
   for(let j=0;j<32;j++){
     const f=(k:number,d:number)=>{const p=circle(k,d);return rim(p.x,p.y)}
     trim.quad(f(j,socketR),f(j+1,socketR),f(j+1,socketLipR),f(j,socketLipR),silver)
   }
 }
 // The inlet shoulder matches the diffuser lip. At the outlet the full
 // 4 mm step lands against the next divider, including the machined seat.
 type Profile=[number,number,string][]
 const inner:Profile=[
    [0,edge,steel],[0,.65,highlights],[.53,0,silver],[1.25,0,'#92a8b1'],
    [1.76,0,'#4b626f'],[1.96,.17,'#142c3a'],[2.45,.17,'#bdcbd2'],
    [2.65,0,'#aabec7'],[4.12,0,'#c8d8de'],[4.35,.18,'#435b65'],
    [4.53,.18,'#1d333f'],[5,.36,graphite],[neck,.36,graphite]
 ]
 const outerProfile=(back:boolean):Profile=>{
   const crown=back?wrap:clampRise,seat=landHeight(back,slope)
   return [
     [0,edge,steel],[0,-crown,silver],[.74,-crown+(back?.74*slope:0),highlights],
     [1.13,-seat,'#4b5e67'],[1.23,.17,dark],[1.47,.17,steel],
     [1.57,-seat,'#95a9b4'],[6.93,-seat,highlights],
     [7.15,-seat+.2,steel],[8.5,0,'#4a5d6a'],[8.72,.2,dark],
     [9,.2,'#192b37'],[neck,.36,graphite]
   ]
 }
 retainers(root,stages[i],half)
 for(const [radius,dir] of [[ri,1],[ro,-1]])for(const back of [true,false]){
   const profile=dir===1?inner:outerProfile(back)
   const count=dir===1?240:divisions
   const X=(x:number)=>back?span-x:x
   for(let j=0;j<profile.length-1;j++){
     const [x,y,col]=profile[j],[xx,yy]=profile[j+1]
     let t=-1
     for(let k=0;k<=(half?count/2:count);k++){
       const a=k*tau/count,now=trim.vertex(at(X(x),radius+dir*y,a),col)
       trim.vertex(at(X(xx),radius+dir*yy,a),col)
       if(k)trim.indices.push(t,t+1,now+1,t,now+1,now)
       t=now
     }
   }
 }
 if(half) for(const sign of [-1,1]){
   const p=(x:number,d:number,recess=false):V=>{
     const local=innerAt(x)+d,a=recess?halfAngleAt(x):0
     return [x,sign*local*Math.cos(a),-local*Math.sin(a)]
   }
   // The section remains open at both ends. Two halves of the inlet
   // floor share an edge up to the nose, where a solid divider starts.
   const section=stations.map(h.section)
   for(let k=0;k<section.length-1;k++){
     const {x,rows,margin}=section[k], {x:xx,rows:next,margin:mm}=section[k+1]
     const sheet=(low:number,high:number,L:number,H:number,col:string,end=col,recess=false)=>{
       grooves.quad(p(x,low,recess),p(xx,L,recess),p(xx,H,recess),p(x,high,recess),col,end)
     }
     const wall=(d:number,D:number,col:string)=>{
       grooves.quad(p(x,d),p(xx,D),p(xx,D,true),p(x,d,true),col,'#253843')
     }
     let prev=margin, last=mm
     for(let j=0;j<rows.length;j++){
       const r=rows[j],s=next[j]
       sheet(prev,r.low,last,s.low,'#718791','#a2b3ba')
       wall(r.low,s.low,'#687e89')
       wall(r.high,s.high,'#9aafb7')
       sheet(r.low,r.a,s.low,s.a,'#11212a','#182935',true)
       sheet(r.b,r.high,s.b,s.high,'#182935','#11212a',true)
       if(x>=h.split){
         wall(r.a,s.a,'#9aafb7')
         wall(r.b,s.b,'#687e89')
         if(x===h.split){
           const start=grooves.vertex(p(x,r.a),highlights)
           grooves.vertex(p(xx,s.a),silver);grooves.vertex(p(xx,s.b),silver)
           grooves.indices.push(start,start+1,start+2)
         }else sheet(r.a,r.b,s.a,s.b,'#a3b7c0','#bfd0d7')
       }
       prev=r.high;last=s.high
     }
     sheet(prev,breadth-margin,last,breadth-mm,steel)
     const station=(x:number,d:number,v:number)=>plane.vertex(p(x,d),'#ffffff',x/span,v)
     const index=station(x,margin,0)
     station(xx,mm,0);station(xx,breadth-mm,holes);station(x,breadth-margin,holes)
     plane.indices.push(index,index+1,index+2,index,index+2,index+3)
   }
   for(const {x,rows,margin} of [section[0],section[section.length-1]]){
     const close=(a:number,b:number)=>grooves.quad(p(x,a),p(x,b),p(x,b,true),p(x,a,true),steel)
     let prev=margin
     for(const {low,a,b,high} of rows){
       close(prev,low)
       if(b>a)close(a,b)
       prev=high
     }
     close(prev,breadth-margin)
     // At a distance the half channel has a filtered end face as well.
     const face=closedEnds[x?1:0], count=x?outletHoles:holes
     const w=.5+height/(2*textureSpan)
     const t=face.vertex(p(x,margin),'#ffffff',.5,0)
     face.vertex(p(x,margin,true),'#ffffff',w,0)
     face.vertex(p(x,breadth-margin,true),'#ffffff',w,count)
     face.vertex(p(x,breadth-margin),'#ffffff',.5,count)
     face.indices.push(t,t+1,t+2,t,t+2,t+3)
   }
   // The four annular headers sit only in the relieved margins. Small polished
   // liners stay visible when the reaction-gas overlay is switched off.
   for(const outer of [false,true]){
     const V2=(x:number,d:number)=>new T.Vector2(x,outer?breadth-d:d)
     const polygon=(g:Surface,profile:T.Vector2[],holes:T.Vector2[][],col:string)=>{
       const triangles=T.ShapeUtils.triangulateShape(profile,holes)
       const points=[...profile,...holes.flat()].map(u=>g.vertex(p(u.x,u.y),col))
       for(const tri of triangles)g.indices.push(...tri.map(j=>points[j]))
     }
     for(const back of [true,false]){
       const X=(t:number)=>back?span-t:t
       const profile=outer?outerProfile(back):inner
       const lip=profile.map(([x,z])=>V2(X(x),z))
       const cap=stations.filter(x=>x>0&&x<=neck).reverse().map(x=>V2(X(x),h.land(x)))
       polygon(trim,[...lip,...cap],[],silver)
     }
     const outline=[V2(neck,.36),V2(neck,.03),V2(span-neck,.03),V2(span-neck,.36),
       ...stations.filter(x=>x>=neck&&x<=span-neck).reverse().map(x=>V2(x,h.land(x)))]
     const openings:T.Vector2[][]=[]
     for(const c of headersFor(i).filter(t=>(t.h>breadth/2)===outer)){
       // Cut a round manifold in global coordinates. Subtract the taper
       // here because p() adds the local radius back at each vertex.
       const circle=(k:number,r:number)=>{
         const x=c.x+r*Math.cos(tau*k/40)
         return new T.Vector2(x,c.h+r*Math.sin(tau*k/40)+innerAt(c.x)-innerAt(x))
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
 const far:T.Mesh[]=[]
 for(const [idx,count] of [holes,outletHoles].entries()){
   const map=apertureMap(i,idx*span)
   const label=(idx?'后端面 · ':'前端面 · ')+count+' 排冷却孔'
   ends[idx].add(root,label,.30,.46,map)
   if(half)far.push(closedEnds[idx].add(root,label+'远景',.30,.46,map))
 }
 if(half){
   cut.add(root,'轴向半剖 · 四角气口及密封边',.25,.45)
   far.push(plane.add(root,'轴向半剖 · 分流槽远景',.26,.45,sectionMap(i)))
   for(const mesh of far)mesh.visible=false
 }
 const detailed=half?grooves.add(root,'轴向半剖 · 单孔分叉及双出口',.25,.45):null
 return Object.assign(root,{setScaleDetail(pxPerMM:number){
    bevels.visible=pxPerMM*frontRo*tau*.95/n>6
    filtered.visible=!bevels.visible
    if(detailed){
      detailed.visible=pxPerMM*h.pitchAt(0)/2>3.6
      for(const mesh of far)mesh.visible=!detailed.visible
    }
 }})
}
