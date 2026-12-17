import * as THREE from 'three'
import {stages} from './design'

const PI=Math.PI, COUNT=24
const clip=(u:number)=>Math.max(0,Math.min(1,u))
const ease=(u:number)=>{u=clip(u); return u*u*(3-2*u)}
const lerp=(a:number,b:number,u:number)=>a+(b-a)*u
// The cut at θ=0 passes through the neutral line of the foil.
const lobe=(theta:number)=>Math.sin(COUNT*theta)

export function mixerDims(i:number,_cool=false){
  const {r:R,ro,ri,fresh,hot:entrained}=stages[i]
  const cold=fresh/(.65*95.47)*1e4, hot=entrained/(.5*29)*1e4 // cm²
  // All three throat boundaries have the same displacement y=8 sin(24θ).
  // In π E[(r2+y)²-(r1+y)²], both the quadratic and mean terms cancel.
  const halfGap=(cold+hot)*100/(4*PI*R)
  const minR=R-halfGap, maxR=R+halfGap
  const split=Math.sqrt(minR**2+hot*100/PI)
  const lead=i?stages[i-1].ro-12+.75:R+4
  return {R,ro,ri,cold,hot,halfGap,minR,maxR,split,lead,amp:8,exit:7,lobes:COUNT}
}
type Dimensions=ReturnType<typeof mixerDims>

function profile(d:Dimensions,x:number,w:number){
  const {R,lead,split,maxR,minR}=d
  if(x<=40){
    const t=ease(x/40), dy=d.amp*w*ease((x-6)/34)
    return {
      inner:x<=22?R-44:lerp(R-44,minR,ease((x-22)/18))+dy*ease((x-22)/18),
      outer:lerp(R+48,maxR,t)+dy,
      divider:lerp(lead,split,t)+dy,
    }
  }
  // The section area is held constant as the corrugations fade downstream.
  if(x<=80){
    const dy=d.amp*w*(1-ease((x-40)/40))
    return {inner:minR+dy,outer:maxR+dy,divider:split+dy}
  }
  if(x<=130){
    const u=(x-80)/50
    const ramp=u<.1?u*u/.2:u>.9 ? .9-(1-u)**2/.2:u-.05
    const h=lerp(d.halfGap,d.exit,ramp/.9)
    return {inner:R-h,outer:R+h,divider:R}
  }
  const t=ease((x-130)/30)
  return {inner:lerp(R-d.exit,d.ri+3,t),outer:lerp(R+d.exit,d.ro-3,t),divider:R-20*t}
}
export function mixerProfile(i:number,cool:boolean,x:number,theta=0){
  return profile(mixerDims(i,cool),x,lobe(theta))
}

type Part='whole'|'sector'|'lobes'
type Rim=(x:number,w:number)=>number
type Strip={positions:number[],indices:number[],uv:number[]}
const geometry=():Strip=>({positions:[],indices:[],uv:[]})
function point(g:Strip,x:number,r:number,t:number){
  g.positions.push(x,r*Math.cos(t),r*Math.sin(t))
  g.uv.push(x/160,t/(2*PI))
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

export function createMixer(i:number,half:boolean,cool=false,part:Part='whole'){
  const d=mixerDims(i,cool), group=new THREE.Group()
  group.name=stages[i].name+' · 24 瓣环形引射器'
  group.userData={...d,part}
  const cut=half||part!=='whole'
  const from=part==='lobes'?-PI/8:part==='sector'?-PI/6:half?-PI:0
  const to=part==='lobes'?PI/8:cut?0:2*PI
  const waves=Math.round((to-from)*COUNT/(2*PI))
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
  const n=waves*(part==='whole'?20:64)
  const inlet=[0,1,2,3,4,5,6,8,10,12,14,16,18,20,22,23,24,25.5,27,29,31,33,35,36.5,38,39,40]
  const mix=[41,43,46,49,53,57,60,63,67,71,74,77,79,80]
  const aft=[82,85,92,102,112,122,125,128,130,131,132,134,136,138,140,142,144,146,148,150,152,154,155,156,157,158,159,160]
  const all=[...inlet,...mix,...aft]
  const gauge=(x:number)=>(.75-.60*ease(x/40))*(1-ease((x-36.5)/3.5))
  const low:Rim=(x,w)=>profile(d,x,w).divider-gauge(x)
  const high:Rim=(x,w)=>profile(d,x,w).divider+gauge(x)
  const foil=geometry(),tip=geometry(),land=geometry()
  // Shared angular and longitudinal tessellation prevents a thin cold slot
  // from disappearing at the underside of a corrugation.
  for(const [skinR,flip] of [[low,true],[high,false]] as const){
    skin(foil,inlet.slice(0,-2),skinR,n,flip)
    skin(tip,inlet.slice(-3),skinR,n,flip)
  }
  edge(land,inlet,low,high,n,true)
  const vane=new THREE.Group()
  vane.name='波瓣隔板总成'
  group.add(vane)
  add('波瓣隔板 · 24 瓣',foil,metal('#c4945b',.70,.29),vane)
  add('波瓣尾缘 · 16 mm 峰谷差',tip,metal('#f5cd86',.61,.27),vane)
  add('波瓣剖口',land,metal('#f9daa4',.50,.29),vane)
  if(part==='lobes')return group

  const outer:Rim=(x,w)=>profile(d,x,w).outer
  const inner:Rim=(x,w)=>profile(d,x,w).inner
  const fairR=(x:number)=>d.R+50-11*ease(x/160)
  // Thin front and rear shoulders locate the removable fairing. The actual
  // pressure boundary is the contoured annular nozzle below it.
  const outerBack:Rim=(x,w)=>x<5||x>155?fairR(x):outer(x,w)+2
  const innerBack:Rim=(x,w)=>inner(x,w)-1.8-.2*ease((x-130)/30)
  const innerXs=all.filter(x=>x>=22)
  const jacket=geometry(),liner=geometry(),coldSide=geometry(),hotSide=geometry(),lands=geometry()
  skin(jacket,all,outerBack,n)
  skin(coldSide,all,outer,n,true)
  skin(liner,innerXs,innerBack,n,true)
  skin(hotSide,innerXs,inner,n)
  edge(lands,all,outer,outerBack,n)
  edge(lands,innerXs,innerBack,inner,n)
  add('波形收敛喷嘴与扩压外壁',jacket,metal('#9aaeb8',.67,.31))
  add('热气环道内壁',liner,metal('#536f7c',.64,.35))
  add('新风环缝气动面',coldSide,metal('#82a7b9',.56,.37))
  add('热端气动面',hotSide,metal('#adc3c7',.50,.35))
  add('引射器壁厚剖口',lands,metal('#e2eef1',.35,.31))
  // A pair of turned lips reinforces the mixer outlet without obstructing it.
  const trim=geometry(),seals=geometry()
  const band=(x:number,len:number,h:number,g:Strip,base:Rim,sign=1)=>{
    const bevel=Math.min(h*.73,len*.23)
    const stations=[x,x+bevel,x+len-bevel,x+len]
    const cap:Rim=(p,w)=>base(p,w)+sign*(h-Math.max(0,bevel-Math.min(p-x,x+len-p)))
    skin(g,stations,cap,n,sign<0)
    if(sign>0)edge(g,stations,base,cap,n)
    else edge(g,stations,cap,base,n)
  }
  for(const dir of [-1,1]){
    const base=dir>0?outerBack:innerBack
    band(80,3.8,1.1,trim,base,dir)
    band(84.05,.9,.30,seals,base,dir)
    band(123.2,1.1,.42,seals,base,dir)
    band(124.6,4.7,1.6,trim,base,dir)
  }
  add('混合筒搭接压边',trim,metal('#c9d5da',.76,.28))
  add('扩压段接缝',seals,metal('#243d4a',.39,.46))

  if(part==='whole'){
    const fair=new THREE.Group()
    fair.name='整流外皮'
    group.add(fair)
    const sleeve=geometry(),collars=geometry(),gaskets=geometry(),chamfers=geometry()
    const top:Rim=x=>fairR(x)
    const under:Rim=(x,w)=>x===5||x===155?outerBack(x,w):fairR(x)-1.45
    const jacketXs=[5,6,8,10,12,15,19,24,30,37,45,55,65,75,85,95,105,115,123,130,136,141,145,148,151,153,154,155]
    skin(sleeve,jacketXs,top,n)
    skin(sleeve,jacketXs,under,n,true)
    edge(chamfers,jacketXs,under,top,n)
    const silver=metal('#b1c0c7',.72,.31)
    silver.map=satin()
    add('钛合金整流蒙皮',sleeve,silver,fair)
    add('整流蒙皮切口',chamfers,metal('#d8e2e4',.46,.36),fair)
    band(5.1,1.2,.33,gaskets,top)
    band(6.4,8.4,1.4,collars,top)
    band(14.9,1.2,.33,gaskets,top)
    band(145,.9,.35,gaskets,top)
    band(146.15,6.6,1.15,collars,top)
    band(152.9,1.85,.31,gaskets,top)
    add('机加工压环',collars,metal('#d4dfe3',.80,.24),fair)
    add('封严接缝',gaskets,metal('#344d58',.41,.38),fair)
    const stations=[[10.6,1.4],[149.45,1.15]]
    const screws=new THREE.InstancedMesh(new THREE.CylinderGeometry(1.8,2.14,1.22,12),metal('#889da9',.8,.28),waves*2)
    const sockets=new THREE.InstancedMesh(new THREE.CylinderGeometry(.87,.87,.1,6),metal('#2c424d',.45,.4),waves*2)
    const mat=new THREE.Matrix4()
    for(const [k,[x,h]] of stations.entries())for(let j=0;j<waves;j++){
      const t=angle(j+(k===0 ? .5 : .75),waves)
      for(const [mesh,distance] of [[screws,.54],[sockets,1.18]] as const){
        const r=fairR(x)+h+distance
        mesh.setMatrixAt(k*waves+j,mat.makeRotationX(t).setPosition(x,r*Math.cos(t),r*Math.sin(t)))
      }
    }
    screws.name='周向连接螺钉'
    sockets.name='内六角凹口'
    fair.add(screws,sockets)
  }
  return group
}
