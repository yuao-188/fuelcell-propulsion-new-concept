import {installLinkage,motion,swing,hingeX,seam,lowerR,vaneEnd,upperX,installFoil} from './linkage'
import {firstWall,installFirstGate} from './firstGate'
import {createSplitter} from './splitter'
import * as THREE from 'three'
import {stages,clampRise,wrap,compressor,splitter} from './design'
import {capScrew} from './fastener'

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
 const collector=i===1
 const inLow=i<2?(collector?splitter.skinR:132):prev.ri,inMid=i?prev.ro+wrap/2:compressor.seatR-1.25
 const inHigh=d.frontRo
 // Accommodate the foil crest and valley between two surfaces of revolution.
 // The second stage has a straight seat for the fixed return lip.
 const hotGap=[21,26,60,78][i], spanR=(hotGap+slot)/2
 const lo=collector?inLow:r-spanR-8, hi=collector?186:r+spanR+8
 const split=collector?164:r+spanR-slot-d.dividerDrop
 return {...d,variable:i>=2,lo,hi,inLow,inMid,inHigh,hoodStart:d.lead-d.hoodLead,split,splitterHalf:i?wrap/2:1.25,collector}
}
// Bore and fairing accessories share the same turned seat stations.
const seatOffset=11.25
export function coverRadius(i:number,x:number){
 const d=stages[i],front=d.lead+seatOffset,rear=d.pack-7
 return d.frontRo+lerp(1.9,clampRise,ease((x-front)/(rear-front)))
}
type Dimensions=ReturnType<typeof mixerDims>
export function landLift(d:typeof stages[number],x:number){
 // Shorten the tangent blend to clear the straight shroud bore at 8.5°.
 const gap=d.pack-x,blend=d.hoodLead?7:4
 return d.slope*gap*(1-ease(gap/blend))
}
export function profile(d:Dimensions,x:number,w=0){
 const {lo,hi,split,throat,mixed,lead}=d
 if(x<=throat){
   const t=ease((x-lead)/d.foilLength), delta=8*w*ease((x-lead-7)/(d.foilLength-7))
   const divider=!d.variable?lerp(d.inMid,split,t)+delta:dividerAt(d,x,0,w)
   return {inner:lerp(d.inLow,lo,t),outer:lerp(d.inHigh,hi,t),divider}
 }
 // Start the second-stage inner turn at the foil tip and finish both
 // walls at the same axial station ahead of the next stack.
 const u=ease((x-mixed)/d.diffuser)
 const innerU=d.collector?ease((x-throat)/(mixed-throat+d.diffuser)):u
 const runout=landLift(d,x)
 const inner=lerp(lo,d.frontRi+1.2,innerU)+runout
 const outer=lerp(hi,d.frontRo-1.2,u)+runout
 return {inner,outer,divider:(inner+outer)/2}
}
const blue=(mid:number,x:number)=>mid-4*ease((x-upperX)/(vaneEnd-upperX))
function dividerRest(d:Dimensions,x:number,w=0){
 const mid=d.inMid
 return x<=vaneEnd?blue(mid,x):
    lerp(mid-4,d.split+8*w,ease((x-vaneEnd)/(d.throat-vaneEnd)))
}
// A shared angular displacement moves every meridional section, including
// the 24 peaks and valleys. The downstream edge has no fixed support.
export function foilEdge(d:Dimensions,opening:number,w=0){
 const {U,b}=motion(d.inMid,opening)
 return swing(d.throat,d.split+8*w,U,b)
}
export function dividerAt(d:Dimensions,x:number,opening:number,w=0){
 if(!d.variable||!opening)return dividerRest(d,x,w)
 if(x<=upperX)return d.inMid
 const {U,b}=motion(d.inMid,opening)
 let left=U.x,right=d.throat
 for(let k=0;k<20;k++){
   const u=(left+right)/2
   if(swing(u,dividerRest(d,u,w),U,b).x<x)left=u
   else right=u
 }
 return swing(left,dividerRest(d,left,w),U,b).r
}
// The upper leaf and the seat sample the same meridians. At full stroke
// each point on the waved edge lands on its own (x,r), including the valleys.
const kneeX=30, kneeR=106, stopR=89.5
function lowerLeaf(d:Dimensions,x:number){
 if(x<=kneeX)return profile(d,x).inner
 // Tangent to the clevis and to the aft seal. The free edge drops
 // almost parallel to the centreline at full bypass.
 const u=clip((x-kneeX)/(seam-kneeX))
 const slope=(d.lo-d.inLow)*1.5/d.throat
 return lerp(profile(d,kneeX).inner,stopR,ease(u))+slope*(seam-kneeX)*u*(1-u)**2
}
function rearWall(d:Dimensions,x:number,w:number,seat=foilEdge(d,100,w)){
 if(x<seat.x){
    const u=clip((x-kneeX)/(seat.x-kneeX))
    return kneeR+(seat.r-kneeR)*Math.sqrt(u*(2-u))
 }
 // Fade only the local seat corrugation, not the 24-point contact line.
 const undulation=(seat.r-foilEdge(d,100).r)*ease((x-seat.x)/(88-seat.x))
 return lerp(seat.r-undulation,d.frontRi+1.2,ease((x-52)/(d.pack-d.outletLand-52)))+landLift(d,x)
}
function gauge(d:Dimensions,x:number){return 2-.8*ease((x-d.mixed)/d.diffuser)}
export function hotWall(d:Dimensions,x:number,opening:number,w=0){
 if(d.collector)return firstWall(x,opening,w)
 if(!d.variable)return profile(d,x,w).inner
 if(x>=kneeX)return rearWall(d,x,w)
 if(!opening||x<hingeX)return lowerLeaf(d,x)
 const m=motion(d.inMid,opening)
 let a=hingeX,b=seam
 for(let k=0;k<18;k++){
   const t=(a+b)/2
   if(swing(t,lowerLeaf(d,t),m.L,m.a).x<x)a=t
   else b=t
 }
 return swing(a,lowerLeaf(d,a),m.L,m.a).r
}
// Approximate the orthogonal projection of each open annular strip at
// its own trailing-edge station. Values in cm², before hardware blockage.
export function edgeAreas(d:Dimensions,opening:number){
 const n=240,{U,b}=motion(d.inMid,opening)
 let cold=0,hot=0
 for(let j=0;j<n;j++){
   const p=swing(d.throat,d.split+8*Math.sin(2*PI*j/n),U,b)
   const {outer}=profile(d,p.x),inner=rearWall(d,p.x,Math.sin(2*PI*j/n))
   cold+=outer*outer-p.r*p.r
   hot+=Math.max(0,p.r*p.r-inner*inner)
 }
 return {cold:cold*PI/(100*n),hot:hot*PI/(100*n),drop:d.split-foilEdge(d,opening).r}
}
export function moveTip(i:number,opening:number){
 const d=mixerDims(i),m=motion(d.inMid,opening)
 return swing(seam,lowerLeaf(d,seam),m.L,m.a)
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
  const from=part==='lobes'?-PI/8:part==='sector'?(i>=1?-PI/12:-PI/144):half?-PI:0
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
  const n=waves*(part==='whole'?20:48)
  const steps=(a:number,b:number,count:number)=>Array.from({length:count+1},(_,k)=>lerp(a,b,k/count))
  const fuse=(...xs:number[][])=>[...new Set(xs.flat().map(x=>+x.toFixed(5)))].sort((a,b)=>a-b)
  const inlet=fuse(steps(lead,throat,d.foilLength/1.875),[lead+seatOffset,lead+7,throat-3,throat-1,throat-.35])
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
  const g=(x:number)=>lerp(d.splitterHalf,.39,ease((x-lead)/d.foilLength))*ease((throat-x)/3)
  if(d.variable){
    if(part==='lobes'){
      const update=installFoil(foil,3,d.inMid,d.throat,(x,w)=>dividerRest(d,x,w))
      foil.rotation.x=PI/8
      group.userData.setOpening=(v:number)=>update(motion(d.inMid,v).b)
      group.userData.setOpening(0)
    }
  }else wall('冷热隔板 · 24 瓣',foil,inlet,(x,w)=>mid(x,w)-g(x),(x,w)=>mid(x,w)+g(x),'#ca9253','#ffd698',n,true)
  if(part==='lobes')return {group,foil,duct,hood}
  if(d.collector)duct.add(createSplitter(half,part==='sector'))
  // The wall lands on the 1.2 mm end-face seal, clear of the first and last slots.
  const land=(x:number)=>ease((x-mixed)/diffuser)
  const skinR:Rim=(x,w)=>outer(x,w)+1.9-.7*land(x)
  const hotXs=d.collector?fuse([splitter.seat],xs.filter(x=>x>splitter.seat)):xs
  if(i>=2){
    // Tangential hinge seat at the root. The back half is fixed and the
    // mouth between the two leaves opens on the hot side of the duct.
    const barrel=Array.from({length:41},(_,j)=>hingeX-1.99*Math.cos(PI*j/40))
    const halfHeight=(x:number)=>Math.sqrt(Math.max(0,1.99**2-(x-hingeX)**2))
    wall('切向铰轴座',duct,barrel,x=>lowerR-halfHeight(x),x=>lowerR+halfHeight(x),'#587b89','#c2d9df')
    const root=hingeX-1.99, attach=barrel[14]
    wall('旁通板前座',duct,[0,...barrel.slice(0,15)],
      x=>lerp(lowerR-2.1,lowerR-halfHeight(attach),ease((x-root)/(attach-root))),
      x=>x<root?d.inLow:lowerR-halfHeight(x),'#456679','#90b1c0')
    // Capture the upstream pin between two seats fixed to the stack face.
    const journal=barrel.map(x=>x-hingeX+upperX)
    const dy=(x:number)=>Math.sqrt(Math.max(0,1.99**2-(x-upperX)**2))
    const center=d.inMid
    wall('蓝板固定铰轴',foil,journal,x=>center-dy(x),x=>center+dy(x),'#415e77','#d9e6ed')
    for(const dir of [-1,1]){
      const outerFace=()=>center+dir*1.99, pocket=(x:number)=>center+dir*dy(x)
      wall('堆面固定轴座',foil,[0,...journal.slice(0,21)],dir>0?pocket:outerFace,dir>0?outerFace:pocket,'#607d8c','#9dbece')
    }
    // Rolled fixed aft guide. The leading return reaches the lower leaf
    // at rest. The opposite face seats against the lobe at full stroke.
    const seatSkin=geometry(), seatEnds=geometry(), count=waves*40
    const after=fuse(steps(49,52,3),steps(52,88,18),hotXs.filter(x=>x>88))
    const rows=14+24+after.length
    const station=(j:number,w:number,k:number):[number,number]=>{
      if(j<=14){
        const u=j/14,a=u*PI/2
        return [seam-(seam-kneeX)*Math.sin(a)+k*2*ease(u),
                kneeR-(kneeR-stopR-1.7*k)*Math.cos(a)]
      }
      const p=foilEdge(d,100,w)
      if(j<=38){
        const a=(j-14)*PI/48
        return [p.x-(p.x-kneeX-2*k)*Math.cos(a),kneeR+(p.r-kneeR-2*k)*Math.sin(a)]
      }
      const x=after[j-39]
      return [x,rearWall(d,x,w,p)-k*gauge(d,x)]
    }
    for(const k of [0,1]){
      const off=seatSkin.positions.length/3
      for(let j=0;j<=rows;j++)for(let h=0;h<=count;h++){
        const t=angle(h,count),[x,r]=station(j,lobe(t),k)
        point(seatSkin,x,r,t)
        const m=off+j*(count+1)+h
        if(j&&h)face(seatSkin,m-count-2,m-count-1,m,m-1,!!k)
      }
      if(cut){
        const t=k?to:from
        for(let j=0;j<=rows;j++){
          const m=seatEnds.positions.length/3
          for(const b of [0,1])point(seatEnds,...station(j,lobe(t),b),t)
          if(j)face(seatEnds,m-2,m-1,m+1,m,!k)
        }
      }
    }
    for(const j of [0,rows])for(let h=0;h<=count;h++){
       const t=angle(h,count),m=seatEnds.positions.length/3
       for(const b of [0,1])point(seatEnds,...station(j,lobe(t),b),t)
       if(h)face(seatEnds,m-2,m-1,m+1,m,j===0)
    }
    add('热侧固定后壁 · 波瓣承接唇',seatSkin,metal('#536e80',.59,.32),duct)
    add('热侧固定后壁剖口',seatEnds,metal('#b8d0dc',.42,.32),duct)
    installLinkage(group,foil,duct,d.inMid,d.throat,x=>lowerLeaf(d,x),(x,w)=>dividerRest(d,x,w),
       (x,w)=>rearWall(d,x,w)-gauge(d,x),half,part==='sector')
  }else if(d.collector){
    group.userData.setOpening=installFirstGate(duct,half,part==='sector')
    group.userData.setOpening(0)
  }else wall('热侧导流内壁',duct,hotXs,(x,w)=>inner(x,w)-2+.8*land(x),inner,'#456679','#90b1c0')
  // Only the cold wall reaches back over the preceding stack. Share the
  // circumferential samples at the rolled edge to avoid a visible seam.
  const shellXs=d.hoodLead?[d.hoodStart,...xs]:xs
  wall('冷侧收敛喷嘴',hood,shellXs,outer,skinR,'#99afbd','#e0eef4')
  const lip=steps(d.hoodStart-.95,d.hoodStart,14)
  const h=(x:number)=>Math.sqrt(Math.max(0,.95**2-(x-d.hoodStart)**2))
  wall('圆弧进气唇缘',hood,lip,x=>d.inHigh+.95-h(x),x=>d.inHigh+.95+h(x),'#c9d8df','#f0f5f8',n)
  // The removable annular cover sits on the dry side of the cold wall.
  // Seat both ends on existing mesh stations, leaving the intake lip open.
  const front=lead+seatOffset,rear=L-7
  const shoulder=inlet.filter(x=>x>lead&&x<=front)
  wall('进气外壳前压肩',hood,shoulder,skinR,
    x=>d.frontRo+1.9-.12*(1-ease((front-x)/1.6)),
    '#bfd0d9','#e0edf0')
  wall('出口压边',hood,endBand,skinR,
    (x,w)=>lerp(skinR(x,w)+.17,d.frontRo+clampRise,ease((L-.25-x)/1.25)),
    '#bfd0d9','#e0edf0')
  // One continuous shroud, with shallow recessed seats for the clamps.
  // The last inlet uses flush fasteners to stay inside the fan divider.
  const flush=i===stages.length-1
  const coverTop=(x:number)=>{
    const gap=Math.min(x-front,rear-x)
    const r=coverRadius(i,x)-.18*(1-ease(gap/1.2))
    return flush?lerp(d.frontRo+.72,r,ease((gap-9.6)/1.8)):r
  }
  const offsets=[0,.45,1.2,1.6,2.6,3.15,8.3,8.85,9.6,10.5,11.4]
  const coverXs=fuse(steps(front,rear,24),offsets.flatMap(dx=>[front+dx,rear-dx]))
  wall('进气环整流蒙皮',hood,coverXs,()=>d.frontRo+.45,coverTop,'#a9bbc5','#ecf3f6')
  const seat=d.frontRo+(flush?1.08:3.15)
  const rings=geometry(),cuts=geometry(),seals=geometry()
  const join=(geom:Strip,stations:number[],top:Rim)=>{
    skin(geom,stations,coverTop,n,true)
    skin(geom,stations,top,n)
    edge(cuts,stations,coverTop,top,n)
  }
  for(const aft of [false,true]){
    const gap=(x:number)=>aft?rear-x:x-front
    const range=(a:number,b:number)=>coverXs.filter(x=>gap(x)>=a-.0001&&gap(x)<=b+.0001)
    join(seals,range(.45,1.6),x=>coverTop(x)+.16)
    join(rings,range(1.6,9.6),x=>{
      const u=gap(x),edge=Math.min(u-1.6,9.6-u)
      return lerp(coverTop(x)+.16,seat,ease(edge/1.4))
    })
  }
  const chrome=metal('#c5d2da',.72,.29)
  if(part==='whole')chrome.map=satin()
  add('前后定位法兰',rings,chrome,hood)
  add('法兰密封圈',seals,metal('#384652',.27,.51),hood)
  add('法兰剖口',cuts,metal('#e4ebef',.4,.37),hood)
  if(part==='whole'){
    const mat=metal('#ffffff',.62,.33)
    mat.vertexColors=true
    const bolts=new THREE.InstancedMesh(capScrew(2.32,flush?.76:1.53,seat),mat,waves*2)
    const mx=new THREE.Matrix4()
    for(let j=0;j<waves;j++)for(const k of [0,1]){
      const theta=angle(j+(k?.75:.25),waves)
      const ax=k?rear-5.6:front+5.6
      bolts.setMatrixAt(2*j+k,mx.makeRotationX(theta).setPosition(ax,seat*Math.cos(theta),seat*Math.sin(theta)))
    }
    bolts.name='进气外壳周向内六角螺钉'
    hood.add(bolts)
  }
  return {group,foil,duct,hood}
}



