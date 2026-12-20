import * as T from 'three'
import {base,tail,stages,heatEnd,fairingX,exhaustR,compressor,wrap} from './design'
import {createMixer} from './mixer'
import {sleeve,ports} from './penetrations'
import {coreExits,inletPorts} from './circuit3d'
import {createStack} from './stacks'

type Pt=[number,number]
const TAU=2*Math.PI
const skin=(color:string,m=.55,r=.32)=>new T.MeshStandardMaterial({color,metalness:m,roughness:r,side:T.DoubleSide})
// Revolve the true wall section. Cut faces are closed with separate planar end caps.
function shape(path:Pt[],half:boolean){
 const pos:number[]=[],index:number[]=[],sides=half?88:176
 for(let j=0;j<path.length;j++){
   const a=path[j],b=path[(j+1)%path.length]
   if(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])<1e-7)continue
   const f=pos.length/3
   for(let k=0;k<=sides;k++){
     const t=-(half?Math.PI:TAU)*k/sides
     for(const [x,r] of [a,b])pos.push(x,r*Math.cos(t),r*Math.sin(t))
     const h=f+k*2
     if(k) index.push(h-2,h-1,h,h,h-1,h+1)
   }
 }
 if(half){
   const tris=T.ShapeUtils.triangulateShape(path.map(([x,y])=>new T.Vector2(x,y)),[])
   for(const sign of [1,-1]){
     const b=pos.length/3
     for(const [x,r] of path)pos.push(x,sign*r,0)
     for(const tri of tris)index.push(...tri.map(j=>j+b))
   }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(index);g.computeVertexNormals();return g
}
export function tooling(group:T.Group,half:boolean) {
 const steel=skin('#aab9c1'), trim=skin('#c8d6dc',.69),deep=skin('#466475'),mix=skin('#4d9f9b'),gold=skin('#c88b49',.64),core=skin('#60748d')
 function add(name:string,path:Pt[],mat=steel){
   const mesh=new T.Mesh(shape(path,half),mat);mesh.name=name;group.add(mesh);return mesh
 }
 function box(name:string,x:number,end:number,ri:number,ro:number,m=steel){
   return add(name,[[x,ri],[x,ro],[end,ro],[end,ri]],m)
 }
 function wall(name:string,path:Pt[],dr:number,m=steel){
   return add(name,[...path,...path.map(([x,y]):Pt=>[x,y+dr]).reverse()],m)
 }
 function arc(name:string,xc:number,rc:number,rad:number,width:number,m=gold){
   const trace=(radius:number)=>Array.from({length:41},(_,j):Pt=>[xc-radius*Math.sin(Math.PI*j/40),rc+radius*Math.cos(Math.PI*j/40)])
   add(name,[...trace(rad),...trace(rad+width).reverse()],m)
 }
 function seam(x:number,r:number,wide=6,mt=trim){
   add('环形压接边',[[x,r],[x+.8,r+2.3],[x+wide-1,r+2.3],[x+wide,r]],mt)
 }
 function rivets(x:number,r:number,n=48){
   const geo=new T.CylinderGeometry(2.3,2.7,2.1,6)
   const o=new T.InstancedMesh(geo,trim,half?n/2:n)
   const m=new T.Matrix4()
   for(let j=0;j<o.count;j++){
    const a=-TAU*(j+.5)/n
    o.setMatrixAt(j,m.makeRotationX(a).setPosition(x,r*Math.cos(a),r*Math.sin(a)))
   }
   o.name='周向紧固件';group.add(o)
 }
 return {steel,trim,deep,mix,gold,core,box,add,wall,arc,seam,rivets}
}


export function buildModule(i:number,half:boolean){
 const st=stages[i], {group:g,foil,duct,hood}=createMixer(i,half)
 const stack=createStack(i,half)
 // The end band also serves as the step that picks up the next cold stream.
 const {add,trim}=tooling(stack,half)
 const a=st.span,b=st.ro
 add('电堆后缘包覆压环',[[a-10,b],[a-8,b+1],[a-5,b+wrap-.5],[a-4,b+wrap],[a,b+wrap],[a,b]],trim)
 stack.position.x=st.pack
 g.add(stack);g.position.x=st.start
 g.name=st.name+'环形电堆及前置混合器'
 return {g,stack,duct,hood,foil}
}
// Only the flow from the last stack enters this exhaust duct.
export function tailDuct(half:boolean){
 const g=new T.Group(),{box,steel,trim,deep,seam,rivets}=tooling(g,half)
 g.name='末级换热段筒壁'
 g.add(sleeve(tail,heatEnd,exhaustR,exhaustR+6,inletPorts,half,steel,'换热段与液氢接管密封套'))
 for(const x of [tail+1,heatEnd-7]){
   seam(x,exhaustR+6)
   rivets(x+3,exhaustR+9.2,36)
 }
 return g
}
export function pipes(half:boolean,extent:'full'|'pair'|'short'|'heat'|'exit'|'join'='full'){
 const g=new T.Group(),{add,box,trim,deep,core,wall}=tooling(g,half)
 const start=extent==='heat'?stages[3].x:extent==='exit'?heatEnd:base
 const stop=extent==='join'?stages[0].x:extent==='pair'?stages[1].end:extent==='short'?stages[1].x:fairingX
 const cuts=[...ports,...coreExits].filter(p=>p.x>start&&p.x<stop).sort((a,b)=>a.x-b.x)
 g.add(sleeve(start,stop,67.6,70,cuts,half,core,'反应气管系中心体'))
 if(extent==='heat'||extent==='exit')return g
 const st=stages[0],front=base+40
 // Elliptical outer volute and concentric splitter nose, tangent at the seams.
 const arc=(xc:number,rc:number,a:number,b:number,sign=-1)=>Array.from({length:51},(_,j):Pt=>[xc+sign*a*Math.sin(Math.PI*j/50),rc+b*Math.cos(Math.PI*j/50)])
 const bronze=skin('#ba854b',.61,.32)
 add('一级自回流前弯外壁',[...arc(front,113.75,38,43.75),...arc(front,115,40,compressor.seatR-115).reverse()],bronze)
 add('一级自回流前弯内壁',[...arc(front,118.12,17,13.88),...arc(front,118.12,15,11.88).reverse()],deep)
 const floor=(_x:number)=>st.ri-2
 const bend:Pt[]=[[front,st.ri-2],[st.x,st.ri-2]]
 wall('一级回流隔壁',bend,2,deep)
 if(extent==='join')return g
 const feed=ports.filter(p=>p.x>st.x&&p.x<st.end)
 g.add(sleeve(st.x,st.end,st.frontRi-2,st.frontRi,feed,half,deep,'一级短回流壁',st.slope))
 for(const x of [front+44,st.x-32]){
   box('短回流密封环',x,x+4,70,72,trim)
   add('回流外阀座',[[x,floor(x)-2.24],[x,floor(x)],[x+4,floor(x+4)],[x+4,floor(x+4)-2.24]],trim)
 }
 add('短回流止回片',[[front+48,102],[front+49,104.24],[front+24,97],[front+23,96]],bronze)
 // The curved inlet to the return duct turns inside the second hot boundary.
 const a=st.end
 const turn=(dr:number)=>Array.from({length:49},(_,j):Pt=>{
  const t=Math.PI*j/96
  return [a+(23+dr)*Math.sin(t),Math.min(147,70+(77+dr)*Math.cos(t))]
 })
 const aft=turn(2)
 add('一级尾端分流弧面',[...turn(0),...aft.slice().reverse()],deep)
 // Bridge from the back of the return elbow to the common Ø148 inner wall.
 // Use the actual sampled elbow edge for both sides of this transition.
 const stage2=stages[1], land=a+stage2.mixed+stage2.diffuser
 const fairing=(depth:number)=> {
   const r=st.ri-depth
   const k=aft.findIndex(p=>p[1]<r)
   const p=aft[k-1],q=aft[k]
   const x=p[0]+(q[0]-p[0])*(p[1]-r)/(p[1]-q[1])
   return Array.from({length:61},(_,j):Pt=>{
     const t=j/60,u=Math.min(1,t/.86)
     return [x+(land-x)*t,r+(stage2.ri-st.ri)*u*u*(3-2*u)]
   })
 }
 add('一级至二级中心体过渡壁',[...fairing(0),...fairing(1.6).reverse()],core)
 return g
}
