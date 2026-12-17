import * as T from 'three'
import {tail,stages,pack,span} from './design'
import {createMixer} from './mixer'
import {sleeve,ports,exits,rails} from './penetrations'
import {sockets} from './headers'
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
export function pipes(half:boolean,extent:'full'|'tail'|'pair'='full'){
 const pair=extent==='pair'
 const g=new T.Group(),{deep,trim,core,box,add,wall,arc,seam}=tooling(g,half)
 const bronze=goldBrown()
 if(!pair){
 wall('中央管系隔离筒尾缘',[[2026,39],[2040,39],[2073,33],[2116,25],[2150,22]],-2.1,deep)
 add('中央管系尾盖',[[2147,0],[2147,20],[2150,22],[2150,0]],trim)
 }
 if(extent==='tail'){
    box('中央隔离筒近段',1610,2026,36.9,41,core)
    box('回流环道近段',1610,2004,56,59,core)
    box('阴极进气总管末段',1610,1922,14,18,skin('#127ac2',.36))
    box('空气总管闷盖',1922,1926,0,18,deep)
    for(const p of exits){
      const {r,theta,size}=rails[p.service],a=theta*Math.PI/180
      const tube=new T.Mesh(new T.CylinderGeometry(size,size,p.x-1610,20),skin(['','#c77a23','#16965a','#1c97a2'][p.service],.36))
      tube.rotation.z=Math.PI/2;tube.position.set((1610+p.x)*.5,r*Math.cos(a),-r*Math.sin(a));g.add(tube)
    }
 }else{
 wall('中央管系隔离筒前缘',[[710,34],[720,39],[740,39]],-2.1,deep)
 const tapsInRange=pair?ports.filter(p=>p.level<2):[...ports,...exits]
 const limit=stages[1].x+span+36
 g.add(sleeve(740,pair?limit:2026,36.9,41,tapsInRange,half,core,'中央管廊与长回流内壁'))
 g.add(sleeve(819,pair?limit:2004,56,59,tapsInRange,half,core,'长回流与顺流汇气隔壁'))
 // Both return paths meet ahead of the divider in the open annular bend.
 add('双回流环隙分隔鼻锥',[...smooth(774,819,49.5,56),...smooth(774,819,52.5,59).reverse(),[773,52.13],[772.5,51],[773,49.87]],core)
 // The first intake turns the two upstream streams through 180 degrees.
 arc('一级双回流前端环形回弯',740,108.5,67.5,2,bronze)
 arc('回弯导流内芯',740,108.5,17.7,1.8,deep)
 box('一级吸气隔板延伸段',740,762,126.2,128,deep)
 wall('短回流外导壁',smooth(740,900,89,89.6),1.8,deep)
 for(const st of pair?stages.slice(0,2):stages){
   const taps=sockets.map(p=>({...p,x:st.x+p.x})).sort((a,b)=>a.x-b.x)
   g.add(sleeve(st.x,st.x+80,st.ri-2,st.ri,taps,half,core,st.name+'四路独立穿舱密封套',.15))
 }
 box('一级回流封隔环',1000,1002,59,144,deep)
 add('前后集气分流唇',[[1000,130],[994,135],[986,140],[1000,144]],trim)
 if(!pair)for(const j of [1,2,3]){
  const end=stages[j].x+80,rr=stages[j+1].r-44
  add('级间内侧排气分流唇',[[end+6,rr+4],[end+14,rr-1],[end+22,rr-1.8],[end+22,rr],[end+16,rr+.35]],trim)
 }
 valve(g,half,863,59,89.05,true)
 valve(g,half,842,41,56,false)
 for(const v of pair?[1032]:[1032,1272,1512,1752])seam(v,59,5,trim)
 }
 if(pair)return g
 // Continuously bounded return bend, free tail flow passes over the outside.
 const turn=Array.from({length:35},(_,i):Pt=>[2026+18.5*Math.sin(Math.PI*i/34),59.5-18.5*Math.cos(Math.PI*i/34)])
 const back=Array.from({length:35},(_,i):Pt=>[2026+20.5*Math.sin(Math.PI*i/34),59.5-20.5*Math.cos(Math.PI*i/34)])
 add('尾端回送环形弯管',[...turn,...back.reverse()],bronze)
 add('尾气回送内芯',[[2004,56],[2015,56.2],[2024,57.5],[2028,59.5],[2027,62],[2023,64.5],[2016,65],[2016,63],[2010,59],[2004,59]],deep)
 seam(1933,59,5,trim)
 return g
}
export function buildModule(i:number,half:boolean,cool:boolean){
 const g=new T.Group(),stack=createStack(i,half),mixer=createMixer(i,half,cool,'whole'),hood=intake(i,half)
 stack.position.x=pack
 // Keep the jacket, mixing duct and corrugated divider independently selectable.
 const skin=mixer.getObjectByName('整流外皮')!,foil=mixer.getObjectByName('波瓣隔板总成')!
 g.add(stack,mixer,hood,skin,foil)
 g.name=stages[i].name+'锥环与引射器'
 return {g,stack,mixer,hood,skin,foil}
}
