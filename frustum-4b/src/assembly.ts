import * as T from 'three'
import {base,tail,stages,pitch,pack,span,pair,starts,length} from './design'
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
 const x=pack,end=x+span,mid=x+span/2
 function bend(a:number,b:number,r0:number,r1:number){
  return Array.from({length:29},(_,j):Pt=>{const u=j/28;return[a+(b-a)*u,r0+(r1-r0)*u*u*(3-2*u)]})
 }
 // Each inlet sits between two cartridges. The end gaps collect the two opposed flows.
 const outerFeed=i===0
 for(let j=0;j<4;j++){
   const a=x+j*pair
   const bottom=outerFeed?ri-3:ro,top=outerFeed?ri:ro+3
   box('布气腔封边',a+66,a+108,bottom,top,mix)
   if(!outerFeed){seam(a+68,top,5);seam(a+101,top,5)}
 }
 for(const off of starts){
   const a=x+off
   box('短堆内缘密封筒',a,a+length,ri-2,ri,deep)
   box('短堆外缘箍带',a,a+length,ro,ro+1.5,core)
   for(const t of [a+2,a+length-7])seam(t,ro+1.5,5)
 }
 // The first stage alone routes hot air back under the inlet. It is supplied from outside.
 if(outerFeed){
   wall('首级入口外弯壁',[...bend(422,x,r+e,ro+37),[x+183,ro+37],[x+358,ro+29],[x+533,ro+21],[end-80,ro+15],[end-67,ro+7],[end-66,ro+3]],3,steel)
   wall('首级入口内弯壁',[...bend(422,x,r-e,ro+4),[x+16,ro+4],[x+18,ro+3]],-3,deep)
   for(let j=1;j<=3;j++)box('集气腔顶盖',x+j*pair-18,x+j*pair+18,ro,ro+3,steel)
   box('首级后腔顶盖',end-18,end,ro,ro+3,steel)
   for(const t of [x+3,x+86,x+173])seam(t,ro+40)
   rivets(x+89,ro+42.5)
   add('前后热气分流隔板',[[mid-1.5,50],[mid-1.5,ro],[mid+1.5,ro],[mid+1.5,50]],deep)
   arc('一级回流大弯外壁',0,r-56.5,61.5,3,gold)
   arc('一级回流弯道内芯',0,r-56.5,8,2.5,deep)
   wall('一级自回流内环',[[0,r-118],...bend(x-90,x,r-118,50),[end,50]],-3,gold)
   wall('一级自回流外环',[[0,r-67],[x,r-67]],3,gold)
   box('一级回流前肩',x-3,x,r-64,ro+1,deep)
   for(const t of [68,312])seam(t,r-64,5,gold)
 }else{
   // Independent inlet under each stage. No cumulative exhaust is forced down the small bore.
   wall('布气总管外弯壁',bend(422,x,r+e,ri-3),3,steel)
   wall('布气总管内弯壁',[...bend(422,x,r-e,50),[end,50]],-3,deep)
   for(let j=0;j<=4;j++){
    const a=x+j*pair
    box('集气腔底板',Math.max(a-18,x),Math.min(a+18,end),ri-3,ri,core)
   }
   box('前腔侧壁',x-3,x,ri,ro,deep)
   box('布气总管端盖',end,end+3,47,ri,deep)
   // Short aft-facing outlets at each collector, flush lips wholly inside the stator root.
   const last=i===4?4:2
   for(let j=0;j<=last;j++){
     const a=x+j*pair, start=j===0?a-3:a-18
     const limit=j===4?a+19:j===2&&i!==4?a+6:a+25
     wall('分级后向排气唇',[[start,ro],[start+2,ro+10],[start+8,ro+18],[start+16,ro+22],[limit,ro+23]],2.5,steel)
     seam(start+13,ro+21.2,4,trim)
   }
   if(i!==4){
     box('分流隔板',mid-1.5,mid+1.5,ri,ro+3,deep)
     wall('后组热气收集罩',[[mid+1.5,ro+3],[mid+9,ro+10],[mid+26,ro+16],[mid+171,ro+21],[end-80,ro+32]],3,steel)
     if(i===3&&cool){
       wall('四级排气分流唇',[[end-80,ro+32],[end-68,ro+36],[end-59,ro+36]],2.5,gold)
       wall('四级引射入口隔板',[[end-65,ro+24],[end-46,ro+28],[end,ro+32]],3,steel)
     }else wall('后组汇流环',[[end-80,ro+32],[end,ro+32]],3,steel)
     seam(end-17,ro+34,6);seam(end-9,ro+35,6);rivets(end-6,ro+37.5)
   }
 }
 if(i<4){
   const next=stages[i+1].r
   const inner=outerFeed?50:ro,outer=outerFeed?ri:ro+32
   if(outerFeed)box('首级后腔侧壁',end,end+3,ri,ro+3,deep)
   else box('热气后腔端板',end,end+3,ri,ro,deep)
   const a=outerFeed?end+3:end
   wall('级间热气跨接内环',[[outerFeed?end:end+3,inner],...bend(end+6,pitch,inner,next-46)],-3,gold)
   wall('级间热气跨接外环',[[a,outer],...bend(end+6,pitch,outer,next+5)],2.5,gold)
   seam(pitch-8,next+7.5,5,trim)
 }else{
   box('末级后腔侧壁',end,end+3,ri,ro,steel)
   wall('末级背面收口',[[end+3,ro-12],[end+16,ro-16],[end+46,ro-42],[end+97,ro-129],[end+139,49],[end+156,42]],-3,core)
   seam(end+4,ro-13,4);seam(end+145,45,5,trim)
 }
 return group
}
export function pipes(half:boolean){
 const g=new T.Group()
 const {box,add,wall,seam,deep,trim}=tooling(g,half)
 const blue=skin('#1376b2',.45),green=skin('#189467',.38),light=skin('#65bda3',.35)
 box('独立反应空气主管',740,tail+125,14,18,blue)
 for(const dir of [-1,1]){
   const p=new T.Mesh(new T.CylinderGeometry(4,4,tail+116-820,18),dir===1?green:light)
   p.name=dir===1?'供氢管':'回氢管';p.rotation.z=Math.PI/2;p.position.set((tail+116+820)/2,dir*29,-6);g.add(p)
 }
 wall('中心管隔离筒',[[760,22],[790,33],[810,39],[tail+156,39],[tail+192,22]],-3,deep)
 for(const st of stages){
   for(const off of [26,span-42])seam(st.x+pack+off,39,6,trim)
 }
 add('尾锥端环',[[tail+156,39],[tail+156,42],[tail+195,24],[tail+215,8],[tail+218,.3],[tail+192,.3],[tail+192,22]],trim)
 box('反应气接头',776,790,18,20,trim)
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


