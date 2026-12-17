import * as T from 'three'
import {tail,stages,pack,span} from './design'
import {createMixer} from './mixer'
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
function tooling(group:T.Group,half:boolean) {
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

function smooth(x0:number,x1:number,r0:number,r1:number,n=21){
 return Array.from({length:n+1},(_,j):Pt=>{const u=j/n;return[x0+(x1-x0)*u,r0+(r1-r0)*u*u*(3-2*u)]})
}
// Tubular lip starts at 54% of the preceding cone. The last station mates to the nozzle.
export function intake(i:number,half:boolean){
 const g=new T.Group(),{trim,deep,wall,add,box}=tooling(g,half)
 const {r}=stages[i], a=i? -span*.46:-156, h=r+48
 const lip=i?h-5:h-16
 const titanium=skin('#93acba',.69,.29)
 wall('掠入式环形集气唇',smooth(a+6,0,lip,h),2,titanium)
 add('圆滑进气前缘',[[a+6,lip],[a+4,lip-.55],[a+2,lip-.35],[a+.45,lip+.28],[a,lip+1.3],[a+.3,lip+2.45],[a+2,lip+3.26],[a+4,lip+3.33],[a+6,lip+2]],trim)
 if(!i){
  for(const x of [-140,-133,-37]){
    const t=(x-a-6)/(-a-6), v=lip+(h-lip)*t*t*(3-2*t)
    box('一级进气罩接缝',x,x+2,v+1.8,v+2.8,deep)
  }
 }
 return g
}
function tailNozzle(half:boolean){
 const g=new T.Group(),{deep,trim,wall,add,seam,box}=tooling(g,half)
 const s=tail
 const shell=Array.from({length:57},(_,j):Pt=>{
  const u=j/56
  return [s+210*u,243-143*u*u*(3-2*u)]
 })
 wall('末级汇流腔与环形排气口',shell,3,skin('#658497',.69,.3))
 add('尾部搭接环',[[s+2,246],[s+4,247],[s+8,246.7],[s+10,245.15]],trim)
 for(const k of [14,19,46,49])wall('尾锥加强圈',shell.slice(k,k+2).map(([x,y])=>[x,y+3] as Pt),k===14?1.2:.7,k<20?deep:trim)
 box('排气唇口',s+206,s+210,103,104.5,trim)
 // A forward-facing annular scoop diverts a small part of the combined flow.
 wall('尾端取气唇',[[s+53,74],[s+63,76],[s+86,78]],2.5,deep)
 add('取气圆边',[[s+53,74],[s+51.6,74.45],[s+51.4,75.5],[s+53,76.5]],trim)
 seam(s+26,59,5,trim)
 return g
}
const goldBrown=()=>skin('#b0804b',.62,.32)
function valve(g:T.Group,half:boolean,x:number,lo:number,hi:number,short:boolean) {
 const {deep,trim,box,add}=tooling(g,half)
 const name=short?'一级短回流':'尾端长回流', tint=skin(short?'#d08040':'#b25053',.55,.30)
 // Two opposed seats leave a continuous metering slot. Thin annular reed is shown open.
 box(name+'节流内环',x,x+3,lo,lo+2.1,deep)
 box(name+'节流外环',x,x+3,hi-2.1,hi,deep)
 add(name+'止回阀座',[[x-2,lo],[x-2,lo+3.2],[x+1,lo+3.2],[x+1,lo+2.1],[x,lo+2.1],[x,lo]],trim)
 add(name+'止回阀片',[[x-2,lo+2],[x-2,lo+3.2],[x-12,lo+6.3],[x-14,lo+6.3],[x-14,lo+5.35]],tint)
 add(name+'外圈止回阀片',[[x,hi-1],[x,hi-2],[x-12,hi-4],[x-12,hi-3]],tint)
}
export function pipes(half:boolean){
 const g=new T.Group(),{deep,trim,core,box,add,wall,arc,seam}=tooling(g,half)
 const blue=skin('#1178b3',.47),green=skin('#128059',.41),light=skin('#65bda3',.38)
 const bronze=goldBrown()
 box('阴极反应气主管',740,2060,14,18,blue)
 for(const dir of [-1,1]){
   const p=new T.Mesh(new T.CylinderGeometry(4,4,1276,24),dir===1?green:light)
   p.name=dir===1?'供氢管':'回氢管';p.rotation.z=Math.PI/2;p.position.set(1410,dir*29,-6);g.add(p)
 }
 for(let i=0;i<5;i++){
  const x=stages[i].x
  box('反应空气接头',x+34,x+41,18,20,trim)
  box('反应管隔离筒衬套',x+30,x+46,35.9,36.9,deep)
 }
 wall('中央管系隔离筒',[[710,34],[720,39],[2040,39],[2073,33],[2116,25],[2150,22]],-2.1,deep)
 add('中央管系尾盖',[[2147,0],[2147,20],[2150,22],[2150,0]],trim)
 box('独立长回流内壁',740,2026,39,41,core)
 box('长回流与顺流汇气隔壁',747,2004,56,59,core)
 add('双回流汇合薄唇',[[747,56],[738,57],[734,57.5],[738,58],[747,59]],trim)
 // The first intake turns the two upstream streams through 180 degrees.
 arc('一级双回流前端环形回弯',740,108.5,67.5,2,bronze)
 arc('回弯导流内芯',740,108.5,17.7,1.8,deep)
 box('一级吸气隔板延伸段',740,762,126.2,128,deep)
 wall('短回流外导壁',smooth(740,900,89,89.6),1.8,deep)
 wall('一级中央孔密封套',[[900,90],[980,78]],2,core)
 for(const st of stages.slice(1))wall(st.name+'中央孔密封套',[[st.x,st.ri-2],[st.x+span,st.ri-14]],2,core)
 box('一级回流封隔环',1000,1002,59,144,deep)
 add('前后集气分流唇',[[1000,130],[994,135],[986,140],[1000,144]],trim)
 for(const j of [1,2,3]){
  const end=stages[j].x+80,rr=stages[j+1].r-44
  add('级间内侧排气分流唇',[[end+6,rr+4],[end+14,rr-1],[end+22,rr-1.8],[end+22,rr],[end+16,rr+.35]],trim)
 }
 valve(g,half,808,59,89.05,true)
 valve(g,half,790,41,56,false)
 for(const v of [1032,1272,1512,1752])seam(v,59,5,trim)
 // Continuously bounded return bend, free tail flow passes over the outside.
 const turn=Array.from({length:35},(_,i):Pt=>[2026+18.5*Math.sin(Math.PI*i/34),59.5-18.5*Math.cos(Math.PI*i/34)])
 const back=Array.from({length:35},(_,i):Pt=>[2026+20.5*Math.sin(Math.PI*i/34),59.5-20.5*Math.cos(Math.PI*i/34)])
 add('尾端回送环形弯管',[...turn,...back.reverse()],bronze)
 add('尾气回送内芯',[[2004,56],[2015,56.2],[2024,57.5],[2028,59.5],[2027,62],[2023,64.5],[2016,65],[2016,63],[2010,59],[2004,59]],deep)
 g.add(tailNozzle(half))
 return g
}
export function buildModule(i:number,half:boolean,cool:boolean){
 const g=new T.Group(),stack=createStack(i,half),mixer=createMixer(i,half,cool,'whole'),hood=intake(i,half)
 stack.position.x=pack
 g.add(stack,mixer,hood)
 g.name=stages[i].name+'锥环与引射器'
 return {g,stack,mixer,hood,skin:mixer.getObjectByName('整流外皮')}
}
