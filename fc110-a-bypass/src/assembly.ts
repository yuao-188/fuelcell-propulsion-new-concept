import {moduleHardware} from './hardware'
import * as T from 'three'
import {base,tail,stages,heatEnd,fairingX,exhaustR,compressor,serviceWall,splitter} from './design'
import {createMixer,landLift} from './mixer'
import {sleeve,ports} from './penetrations'
import {coreExits,inletPorts,circuit} from './circuit3d'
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
 hood.add(moduleHardware(i,half))
 const stack=createStack(i,half)
 stack.position.x=st.pack
 g.add(stack);g.position.x=st.start
 g.name=st.name+'圆台电堆及前置混合器'
 return {g,stack,duct,hood,foil}
}
// The service lines remain continuous in the open centre. No short
// sleeve is inserted between modules in the isolated mixer view.
export function bypassBay(i:number,half:boolean){
 const g=new T.Group()
 g.name='级间旁通与反应气管组'
 if(i===1)g.add(pipes(half,'bay'))
 g.add(circuit(half,i-1,i,false,true))
 return g
}

// The fourth stack discharge and the bypass share the exchanger inlet.
export function tailDuct(half:boolean){
 const g=new T.Group(),{add,steel,trim,deep,rivets}=tooling(g,half)
 g.name='末级换热段筒壁'
 const r=exhaustR+6
 g.add(sleeve(tail,heatEnd,exhaustR,r,inletPorts,half,steel,'换热段外筒与进液口'))
 add('末级压环后座',[[tail,r],[tail+.5,r+1.2],[tail+2,r+2.13],[tail+7,r+2.13],[tail+8,r+1.3],[tail+10,r]],trim)
 rivets(tail+4.5,r+3.18,36)
 // Threaded side of the removable nozzle flange. Keep the short inlet
 // penetration clear and leave the exchanger bore unchanged at the joint.
 add('换热筒后法兰根部',[[heatEnd-13,r],[heatEnd-9,r+.95],[heatEnd-7,r+.95],
   [heatEnd-5.5,r+2.1],[heatEnd-5.5,r]],deep)
 add('换热筒后法兰',[[heatEnd-5.5,r],[heatEnd-5.5,r+3.4],[heatEnd-4.65,r+4.25],
   [heatEnd-.6,r+4.25],[heatEnd,r+3.65],[heatEnd,r]],trim)
 return g
}
// Stations are measured from the first inlet. The axisymmetric air tube and
// the return liner have separate tapers. Share them with the flow centreline.
const taper=(u:number,a:number,b:number)=>{
 const t=Math.max(0,Math.min(1,(u-a)/(b-a)))
 return t*t*(3-2*t)
}
const shoulder=90, junction=154, bendEnd=40
const dividerEnd=102, bendRadius=112, lipLength=7, lipThickness=2.5
const neckStart=stages[0].x+42,neckEnd=stages[0].x+88
const coreOuter=(u:number)=>compressor.sleeveRo+(70-compressor.sleeveRo)*taper(u,shoulder,junction)
  +(splitter.barrelR-70)*taper(base+u,neckStart,neckEnd)
function returnLiner(u:number){
 const first=stages[0]
 if(u>=first.pack)return first.innerAt(u-first.pack)-2
 return bendRadius+(first.frontRi-2-bendRadius)*taper(u,dividerEnd,junction)+landLift(first,u)
}
const bendLip=(u:number)=>compressor.sleeveRo+lipThickness*(1-taper(u,bendEnd,bendEnd+lipLength))
export const returnMid=(u:number)=>(coreOuter(u)+(bendLip(u)-compressor.sleeveRo)+returnLiner(u))*.5

export function pipes(half:boolean,extent:'full'|'bay'|'pair'|'short'|'heat'|'join'='full'){
 const g=new T.Group(),{add,box,trim,deep,core,wall}=tooling(g,half)
 // Only the short exhaust nose carries the wet exhaust outlet gland.
 // Its inlet lip and seat are separate from the forward return housing.
 if(extent==='full'||extent==='heat'){
   const x=tail+116
   add('尾锥前缘收边',[[x-2.4,68.8],[x-2.05,69.55],[x-1.26,70],[x,70],
     [x,70-serviceWall],[x-1.26,70-serviceWall],[x-2.05,68.05]],trim)
   g.add(sleeve(x,fairingX,70-serviceWall,70,[coreExits[1]],half,core,'尾锥排气接头座'))
 }
 if(extent==='heat')return g
 const start=base+junction,firstEnd=stages[0].end
 // The return bend lands on R66.5 from x=14 to x=16.2, measured
 // from the first stack outlet. Leave every line exposed beyond it.
 if(extent==='join'){
   g.add(sleeve(start,stages[0].x,70-serviceWall,70,[],half,core,'一级增压过渡'))
 }else{
   const barrel=(a:number,b:number,r:number)=>{
     const holes=ports.filter(p=>p.x>a&&p.x<b)
     g.add(sleeve(a,b,r-serviceWall,r,holes,half,core,'一级回流中心体'))
   }
   barrel(extent==='bay'?stages[0].x:start,neckStart,70)
   const taperWall=Array.from({length:27},(_,j):Pt=>{
     const u=neckStart+(neckEnd-neckStart)*j/26
     return [u,coreOuter(u-base)-serviceWall]
   })
   wall('中心体变径过渡',taperWall,serviceWall,core)
   barrel(neckEnd,firstEnd+16.2,splitter.barrelR)
 }
 const st=stages[0],front=base+bendEnd
 const trace=(a:number,b:number,count:number,fn:(u:number)=>number)=>Array.from({length:count+1},(_,i):Pt=>{
   const u=a+(b-a)*i/count
   return [base+u,fn(u)]
 })
 if(extent==='bay'){
   const feed=ports.filter(p=>p.x>st.x&&p.x<st.end)
   g.add(sleeve(st.x,st.end,st.frontRi-2,st.frontRi,feed,half,deep,'一级短回流壁',st.slope))
   return g
 }
 const outer=trace(shoulder,junction,64,coreOuter)
 const bore=trace(shoulder,junction,64,u=>compressor.sleeveRi+(67.6-compressor.sleeveRi)*taper(u,shoulder,junction))
 add('堆前增压段中心管',[[base,compressor.sleeveRo],...outer,...bore.reverse(),[base,compressor.sleeveRi]],core)
 // The outer elbow and the compressor flange share the 50-section ellipse.
 // The lower lip tapers onto the barrel without projecting into the bore.
 const arc=(rc:number,a:number,b:number)=>Array.from({length:51},(_,j):Pt=>[front-a*Math.sin(Math.PI*j/50),rc+b*Math.cos(Math.PI*j/50)])
 const bronze=skin('#ba854b',.61,.32)
 const rc=(compressor.seatR+compressor.sleeveRo)/2,rb=compressor.seatR-rc
 add('一级自回流前弯外壁',[...arc(rc,40-lipThickness,rb-lipThickness),
   ...trace(bendEnd,bendEnd+lipLength,10,bendLip).slice(1),...arc(rc,40,rb).reverse()],bronze)
 add('一级自回流前弯内壁',[...arc(122,17,10),...arc(122,15,8).reverse()],deep)
 wall('一级回流隔壁',[[front,bendRadius],...trace(dividerEnd,junction,52,returnLiner),...trace(st.pack-4,st.pack,12,returnLiner)],2,deep)
 if(extent==='join')return g
 const feed=ports.filter(p=>p.x>st.x&&p.x<st.end)
 g.add(sleeve(st.x,st.end,st.frontRi-2,st.frontRi,feed,half,deep,'一级短回流壁',st.slope))
 // Machine the two valve seats only on the straight section after the taper.
 const hinge=st.x-8, roof=st.frontRi-2
 for(const x of [base+junction+2,hinge]){
   box('短回流密封环',x,x+4,70,72,trim)
   box('回流外阀座',x,x+4,roof-2.24,roof,trim)
 }
 add('短回流止回片',[[hinge,roof-2.24],[hinge,roof-.8],[hinge-19,roof-7.2],[hinge-20,roof-8.24]],bronze)
 // The fixed lip and its sealed return bend belong to the second inlet.
 return g
}

