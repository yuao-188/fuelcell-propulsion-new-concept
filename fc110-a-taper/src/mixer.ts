import * as THREE from 'three'
import {stages,clampRise,wrap,compressor} from './design'

const PI=Math.PI, COUNT=24
const clip=(u:number)=>Math.max(0,Math.min(1,u))
const ease=(u:number)=>{u=clip(u); return u*u*(3-2*u)}
const lerp=(a:number,b:number,u:number)=>a+(b-a)*u
// The cut at θ=0 passes through the neutral line of the foil.
const lobe=(theta:number)=>Math.sin(COUNT*theta)

// Scheme C uses the full upstream hot outlet after the first split.
// A 4 mm edge band shields each intake. Its outer face sets the net step.
export function mixerDims(i:number){
 const d=stages[i], {r,slot}=d
 const prev=stages[i-1]
 const inLow=i<2?(i?149:132):prev.ri,inMid=i?prev.ro+wrap/2:compressor.seatR-1.25
 const inHigh=d.frontRo
 // Preserve the two throat boundaries. Only the separator turns farther
 // inward on the interstage mixers, with zero displacement at its root.
 const hotGap=[21,26,60,78][i]
 const lo=r-(hotGap+slot)/2,hi=r+(hotGap+slot)/2
 return {...d,lo,hi,inLow,inMid,inHigh,hoodStart:d.lead-d.hoodLead,split:hi-slot-d.dividerDrop,splitterHalf:i?wrap/2:1.25}
}
type Dimensions=ReturnType<typeof mixerDims>
export function landLift(d:typeof stages[number],x:number){
 // Shorten the tangent blend to clear the straight shroud bore at 8.5°.
 const gap=d.pack-x,blend=d.hoodLead?7:4
 return d.slope*gap*(1-ease(gap/blend))
}
export function profile(d:Dimensions,x:number,w=0){
 const {lo,hi,split,throat,mixed,lead}=d
 if(x<throat){
   const t=ease((x-lead)/45), delta=8*w*ease((x-lead-7)/38)
   return {inner:lerp(d.inLow,lo,d.inLow===149?ease((x-7)/38):t)+delta,outer:lerp(d.inHigh,hi,t)+delta,divider:lerp(d.inMid,split,t)+delta}
 }
 if(x<mixed){
   const delta=8*w*(1-ease((x-throat)/20))
   return {inner:lo+delta,outer:hi+delta,divider:split+delta}
 }
 // Round the inlet and outlet of each diffuser whilst preserving its length.
 const u=ease((x-mixed)/d.diffuser)
 // The last part of the distribution land turns onto the conical face.
 // Match the negative generator slope without lifting the entire diffuser.
 const runout=landLift(d,x)
 const inner=lerp(lo,d.frontRi+1.2,u)+runout
 const outer=lerp(hi,d.frontRo-1.2,u)+runout
 return {inner,outer,divider:(inner+outer)/2}
}
type Part='whole'|'sector'|'lobes'
type Rim=(x:number,w:number)=>number
type Strip={positions:number[],indices:number[],uv:number[]}
const geometry=():Strip=>({positions:[],indices:[],uv:[]})
function point(g:Strip,x:number,r:number,t:number){
  g.positions.push(x,r*Math.cos(t),r*Math.sin(t))
  g.uv.push(x/205.62,t/(2*PI))
}
function face(g:Strip,a:number,b:number,c:number,d:number,flip:boolean){
  if(flip)g.indices.push(a,c,b,a,d,c)
  else g.indices.push(a,b,c,a,c,d)
}
function finish(g:Strip){
  const x=new THREE.BufferGeometry()
  x.setAttribute('position',new THREE.Float32BufferAttribute(g.positions,3))
  x.setAttribute('uv',new THREE.Float32BufferAttribute(g.uv,2))
  x.setIndex(g.indices)
  x.computeVertexNormals()
  return x
}
// Faint circumferential tool tracks. The mip chain keeps distant views stable.
function satin(){
  const pixels=new Uint8Array(1024*4)
  let seed=37
  for(let i=0;i<1024;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const t=232+(seed>>>28)+Math.round(4*Math.sin(.18*i))
    pixels.set([t,t,t,255],4*i)
  }
  const tex=new THREE.DataTexture(pixels,1024,1)
  tex.generateMipmaps=true
  tex.magFilter=THREE.LinearFilter
  tex.minFilter=THREE.LinearMipmapLinearFilter
  tex.anisotropy=4
  tex.needsUpdate=true
  return tex
}

export function createMixer(i:number,half:boolean,part:Part='whole'){
  const d=mixerDims(i), group=new THREE.Group()
  group.name=stages[i].name+' · 24 瓣环形引射器'
  group.userData={...d,part}
  const cut=half||part!=='whole'
  const from=part==='lobes'?-PI/8:part==='sector'?-PI/144:half?-PI:0
  const to=part==='lobes'?PI/8:cut?0:2*PI
  const waves=Math.ceil((to-from)*COUNT/(2*PI))
  const angle=(k:number,n:number)=>from+(to-from)*k/n
  const metal=(color:string,m:number,r:number)=>{
    const mat=new THREE.MeshStandardMaterial({color,metalness:m,roughness:r,side:THREE.DoubleSide})
    if(part==='sector'){mat.emissive.copy(mat.color);mat.emissiveIntensity=.095}
    mat.userData.keepColor=true
    return mat
  }
  const add=(name:string,g:Strip,m:THREE.Material,parent=group)=>{
    if(!g.indices.length)return
    const mesh=new THREE.Mesh(finish(g),m)
    mesh.name=name
    parent.add(mesh)
  }

  function skin(g:Strip,xs:number[],f:Rim,n:number,flip=false){
    const offset=g.positions.length/3
    for(let j=0;j<xs.length;j++){
      for(let k=0;k<=n;k++){
        const t=angle(k,n)
        point(g,xs[j],f(xs[j],lobe(t)),t)
        if(j>0&&k>0){
          const c=offset+j*(n+1)+k
          face(g,c-n-2,c-n-1,c,c-1,flip)
        }
      }
    }
  }

  // Close axial lands and angular cuts separately to retain crisp edge lighting.
  function edge(g:Strip,xs:number[],a:Rim,b:Rim,n:number,noTip=false){
    for(const end of [0,1]){
      if(!end||!noTip){
        const x=xs[end?xs.length-1:0]
        for(let k=0;k<=n;k++){
          const t=angle(k,n),w=lobe(t),m=g.positions.length/3
          point(g,x,a(x,w),t);point(g,x,b(x,w),t)
          if(k)face(g,m-2,m-1,m+1,m,!end)
        }
      }
      if(cut){
        const t=end?to:from,w=lobe(t)
        for(let j=0;j<xs.length;j++){
          const m=g.positions.length/3,x=xs[j]
          point(g,x,a(x,w),t);point(g,x,b(x,w),t)
          if(j===0)continue
          if(noTip&&j===xs.length-1)g.indices.push(m-2,end?m:m-1,end?m-1:m)
          else face(g,m-2,m-1,m+1,m,!!end)
        }
      }
    }
  }
  const {pack:L,lead,throat,mixed,diffuser}=d
  const n=waves*(part==='whole'?18:48)
  const steps=(a:number,b:number,count:number)=>Array.from({length:count+1},(_,k)=>lerp(a,b,k/count))
  const fuse=(...xs:number[][])=>[...new Set(xs.flat().map(x=>+x.toFixed(5)))].sort((a,b)=>a-b)
  const inlet=fuse(steps(lead,throat,24),[lead+7,throat-3,throat-1,throat-.35])
  const endBand=steps(L-7,L-.25,16)
  const xs=fuse(inlet,steps(throat,mixed,12),steps(mixed,mixed+diffuser,32),
                steps(mixed+diffuser,L,14),steps(L-14,L,18),steps(L-4,L,12),endBand,[L-.12,L])
  const foil=new THREE.Group(),duct=new THREE.Group(),hood=new THREE.Group()
  foil.name='波瓣隔板';duct.name='热侧内壁与连续扩压段';hood.name='冷侧收敛壁与唇口';group.add(foil,duct,hood)
  const inner:Rim=(x,w)=>profile(d,x,w).inner
  const outer:Rim=(x,w)=>profile(d,x,w).outer
  const mid:Rim=(x,w)=>profile(d,x,w).divider
  function wall(name:string,parent:THREE.Group,stations:number[],a:Rim,b:Rim,color:string,trim:string,segments=n,tip=false){
    const skins=geometry(),edges=geometry()
    skin(skins,stations,a,segments,true);skin(skins,stations,b,segments)
    edge(edges,stations,a,b,segments,tip)
    const m=metal(color,.64,.31)
    if(parent===hood&&part==='whole')m.map=satin()
    add(name,skins,m,parent);add(name+'剖口',edges,metal(trim,.41,.33),parent)
  }
  const g=(x:number)=>lerp(d.splitterHalf,.39,ease((x-lead)/45))*ease((throat-x)/3)
  wall('冷热隔板 · 24 瓣',foil,inlet,(x,w)=>mid(x,w)-g(x),(x,w)=>mid(x,w)+g(x),'#ca9253','#ffd698',n,true)
  if(part==='lobes')return {group,foil,duct,hood}
  // The wall lands on the 1.2 mm end-face seal, clear of the first and last slots.
  const land=(x:number)=>ease((x-mixed)/diffuser)
  const skinR:Rim=(x,w)=>outer(x,w)+1.9-.7*land(x)
  wall('热侧导流内壁',duct,xs,(x,w)=>inner(x,w)-2+.8*land(x),inner,'#456679','#90b1c0')
  // Only the cold wall reaches back over the preceding stack. Share the
  // circumferential samples at the rolled edge to avoid a visible seam.
  const shellXs=d.hoodLead?[d.hoodStart,...xs]:xs
  wall('冷侧收敛喷嘴',hood,shellXs,outer,skinR,'#99afbd','#e0eef4')
  const lip=steps(d.hoodStart-.95,d.hoodStart,14)
  const h=(x:number)=>Math.sqrt(Math.max(0,.95**2-(x-d.hoodStart)**2))
  wall('圆弧进气唇缘',hood,lip,x=>d.inHigh+.95-h(x),x=>d.inHigh+.95+h(x),'#c9d8df','#f0f5f8',n)
  // The removable annular cover sits on the dry side of the cold wall.
  // Seat both ends on existing mesh stations, leaving the intake lip open.
  const front=lead+7,rear=L-7
  const shoulder=inlet.filter(x=>x>lead&&x<=front)
  wall('进气外壳前压肩',hood,shoulder,skinR,
    x=>d.frontRo+1.9-.12*(1-ease((front-x)/1.6)),
    '#bfd0d9','#e0edf0')
  wall('出口压边',hood,endBand,skinR,
    (x,w)=>lerp(skinR(x,w)+.17,d.frontRo+clampRise,ease((L-.25-x)/1.25)),
    '#bfd0d9','#e0edf0')
  // A straight bore clears the raised diffuser runout. The outer face
  // tapers from the inlet shoulder onto the stack clamp, with turned edges.
  const coverXs=fuse(steps(front,rear,24),[front+.45,front+1.2,rear-1.2,rear-.45])
  const coverTop=(x:number)=>d.frontRo+lerp(1.9,clampRise,ease((x-front)/(rear-front)))
    -.18*(1-ease(Math.min(x-front,rear-x)/1.2))
  wall('进气环整流蒙皮',hood,coverXs,()=>d.frontRo+.45,coverTop,'#a9bbc5','#ecf3f6')
  return {group,foil,duct,hood}
}
