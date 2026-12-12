import * as T from 'three'
import {base,tail,stages,pitch,pack} from './design'
import {mixerDims,createMixer} from './mixer'
import {createStack} from './stacks'

type Pt=[number,number]
const TAU=2*Math.PI
const skin=(color:string,m=.55,r=.32)=>new T.MeshStandardMaterial({color,metalness:m,roughness:r,side:T.DoubleSide})
// Revolve the true wall section. Cut faces are closed with separate planar end caps.
function shape(path:Pt[],half:boolean){
 const pos:number[]=[],index:number[]=[],sides=half?72:144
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
export function plenums(i:number,half:boolean,cool:boolean){
 const group=new T.Group(),{steel,deep,trim,mix,gold,core,box,add,wall,arc,seam,rivets}=tooling(group,half)
 const {r,ri,ro}=stages[i], e=mixerDims(i,cool).exit
 const x=pack,end=x+292
 // Outlet of the diffuser turns into a 360-degree radial distribution chamber.
 function bend(r0:number,r1:number){
  return Array.from({length:29},(_,j):Pt=>{const u=j/28;return[422+(x-422)*u,r0+(r1-r0)*u*u*(3-2*u)]})
 }
 wall('扩压出口外弯壁',[...bend(r+e,ro+78),[x+152,ro+78],[x+167,ro+75],[x+180,ro+64],[x+186,ro+49]],3,steel)
 wall('扩压出口内弯壁',[...bend(r-e,ro+4),[x+83,ro+4],[x+99,ro+3],[x+106,ro]],-3,deep)
 add('布气腔下游弯角',[[x+186,ro+49],[x+189,ro+52],[x+189,ro],[x+186,ro]],steel)
 box('中间布气腔底板',x+106,x+186,ri-4,ri,mix)
 box('前集气腔外环',x,x+60,ro-3,ro,steel)
 box('后集气腔外环',x+232,end,ro-3,ro,steel)
 box('后集气腔定位圈',x+238,x+245,ro,ro+3,deep)
 seam(x+255,ro);seam(x+284,ro,7);rivets(x+287,ro+3.1)
 for(const t of [x+3,x+87,x+140])seam(t,ro+81,6)
 rivets(x+90,ro+84)
 if(i===0){
   // One complete annular U-turn. The two concentric skins meet both inlet radii exactly.
   arc('一级回流大弯外壁',0,r-56.5,61.5,3,gold)
   arc('一级回流弯道内芯',0,r-56.5,8,2.5,deep)
   wall('一级自回流内环',[[0,r-118],[x,r-118]],-3,gold)
   wall('一级自回流外环',[[0,r-67],[x,r-67]],3,gold)
   box('一级前端回流口内界',x-3,x,ri,r-118,deep)
   box('一级前端回流口外界',x-3,x,r-67,ro,deep)
   box('一级集气腔底板',x,x+60,ri-4,ri,gold)
   box('封闭内环前端',x-3,x,100,ri,core)
   for(const t of [68,312])seam(t,r-64,5,gold)
 }else{
   box('前集气腔隔板',x-3,x,ri-2,ro,deep)
 }
 if(i<4){
   const next=r+10
   box('级间热气入口内挡板',end,end+3,ri-2,next-46,deep)
   box('级间热气入口外挡板',end,end+3,next+5,ro,deep)
   wall('热气跨接环道内壁',[[end+3,next-46],[pitch,next-46]],-3,gold)
   wall('热气跨接环道外壁',[[end+3,next+5],[pitch,next+5]],2.5,gold)
   seam(end+9,next+7.5,5);seam(pitch-12,next+7.5,5)
   if(i!==3||!cool)box('后集气腔底板',x+232,end,ri-4,ri,deep)
   else {
    box('四级调流滑套',x+232,x+276,ri-4,ri,gold)
    box('四级分流阀唇',x+276,x+281,ri-6,ri-1,trim)
   }
   wall('内环排气段',[[end,ri],[end+102,ri],[pitch+320,ri+10],[pitch+x,ri+10]],-4,core)
 }else{
   box('末级集气背板',end,end+4,ri,ro,steel)
   wall('内环尾喷口',[[end,ri],[end+46,ri],[end+184,ri-16],[end+244,ri-18]],-4,core)
   for(const a of [18,31])seam(end+a,ri,5,trim)
   seam(end+236,ri-17.6,6,trim)
 }
 for(const q of [60,186]) box('短堆内径密封筒',x+q,x+q+46,ri-4,ri,core)
 return group
}
export function pipes(half:boolean){
 const g=new T.Group()
 const {box,add,wall,seam,deep,trim}=tooling(g,half)
 const blue=skin('#1376b2',.45),green=skin('#189467',.38),light=skin('#65bda3',.35)
 const s=base+pack
 box('独立反应空气主管',740,tail+190,14,18,blue)
 for(const dir of [-1,1]){
   const p=new T.Mesh(new T.CylinderGeometry(5,5,tail+158-820,18),dir===1?green:light)
   p.name=dir===1?'供氢管':'回氢管';p.rotation.z=Math.PI/2;p.position.set((tail+158+820)/2,dir*47,-6);g.add(p)
 }
 wall('中心管隔离筒',[[760,22],[790,37],[830,68],[893,91],[950,100],[tail+146,100],[tail+210,91],[tail+288,32]],-3,deep)
 for(const st of stages){
   seam(st.x+pack+119,100,7,trim);seam(st.x+pack+168,100,7,trim)
   box('管系导向架',st.x+pack+140,st.x+pack+147,18,97,deep)
 }
 add('尾锥端环',[[tail+285,31],[tail+288,32],[tail+314,12],[tail+322,1],[tail+285,1]],trim)
 box('反应气接头',s-244,s-228,18,20,trim)
 return g
}
export function buildModule(i:number,half:boolean,cool:boolean){
 const g=new T.Group()
 const stack=createStack(i,half);stack.position.x=pack
 const mixer=createMixer(i,half,cool,'whole')
 const hood=plenums(i,half,cool);g.add(stack,mixer,hood)
 g.name=stages[i].name+'掺混与换热段'
 return {g,stack,mixer,hood}
}
export function envelope(half:boolean){
 const g=new T.Group(),{wall,seam,trim}=tooling(g,half)
 const skin=new T.MeshStandardMaterial({color:'#90b8c4',metalness:.23,roughness:.35,transparent:true,opacity:.21,depthWrite:false,side:T.DoubleSide})
 const lead=Array.from({length:25},(_,i):Pt=>{const t=i/24;return[380+600*t,604.875+75.125*t*t*(3-2*t)]})
 wall('外涵参考罩',[...lead,[tail+98,680]],4,skin)
 for(let i=0;i<=4;i++)seam(stages[i].x+pack+120,684,8,trim)
 seam(tail+90,684,8,trim);return g
}


