import * as T from 'three'
import {tail,end} from './design'

const deg=Math.PI/180
const steps=(a:number,b:number,n:number)=>Array.from({length:n+1},(_,i)=>a+i*(b-a)/n)
const inner=(x:number)=>{
  const u=(x-tail)/(end-tail)
  return 243-143*u*u*(3-2*u)
}
type Pt=[number,number]
type Vertex=[number,number,number]
const xyz=(x:number,r:number,a:number):Vertex=>[x,r*Math.cos(a),-r*Math.sin(a)]

// The fixed fairing follows the original 56-station collector profile.
// A small patch around each radial service connection is cut into both
// skins and joined through the wall, even where its slope changes.
export function createNozzle(half:boolean):T.Group{
  const g=new T.Group()
  g.name='末级固定排气收缩段'
  const stop=half?Math.PI:Math.PI*2
  const fullAngles=steps(0,stop,half?90:180)
  const metal=(color:string,m=.55,r=.32)=>new T.MeshStandardMaterial({
    color,metalness:m,roughness:r,side:T.DoubleSide
  })
  const deep=metal('#466475'),trim=metal('#c8d6dc',.69)
  const pos:number[]=[],ix:number[]=[]
  function patch(u:number[],v:number[],get:(s:number,t:number)=>Vertex){
    const n=pos.length/3
    for(let j=0;j<u.length;j++)for(let k=0;k<v.length;k++){
      pos.push(...get(u[j],v[k]))
      if(j&&k){
        const a=n+j*v.length+k,b=a-v.length
        ix.push(b-1,b,a,a,a-1,b-1)
      }
    }
  }
  function mesh(name:string,m:T.Material,curved=false){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geo.setIndex(ix)
    geo.computeVertexNormals()
    if(curved){
      // Matching analytic normals avoid highlights along the patch boundaries.
      const n=geo.getAttribute('normal')
      for(let k=0;k<n.count;k++){
        const x=pos[k*3],y=pos[k*3+1],z=pos[k*3+2],r=Math.hypot(y,z)
        const u=(x-tail)/(end-tail),s=858*u*(1-u)/(end-tail)
        const f=(r<inner(x)+1.5?-1:1)/Math.hypot(1,s)
        n.setXYZ(k,f*s,f*y/r,f*z/r)
      }
    }
    const part=new T.Mesh(geo,m)
    part.name=name
    g.add(part)
    pos.length=ix.length=0
  }

  const original=steps(tail,end,56)
  const xc=tail+23,stations=new Set(original)
  const ports=[[-6,8],[-2,7],[2,13],[6,7]].filter(([angle])=>!half||angle>0)
  for(const [,d] of ports){
    for(const a of steps(0,Math.PI,16))stations.add(xc+.5*d*Math.cos(a))
  }
  const xs=[...stations].sort((a,b)=>a-b)
  const regular=steps(8*deg,half?Math.PI:352*deg,half?86:172)
  const offset=(x:number,h:number,d:number)=>{
    const y=Math.sqrt(Math.max(0,d*d/4-(x-xc)**2))
    return Math.asin(y/(inner(x)+h))
  }
  for(const h of [0,3]){
    const axial=h===0?xs:xs.slice().reverse()
    patch(axial,regular,(x,a)=>xyz(x,inner(x)+h,a))
    for(const [angle,d] of ports){
      const a=angle*deg
      for(const sign of [-1,1]){
        patch(axial,sign<0?[1,.5,0]:[0,.5,1],(x,t)=>{
          const b=offset(x,h,d)
          return xyz(x,inner(x)+h,a+sign*(b+(2*deg-b)*t))
        })
      }
    }
  }
  mesh('末级汇流腔与环形排气口',metal('#658497',.69,.3),true)
  for(const [angle,d] of ports){
    const bore=xs.filter(x=>Math.abs(x-xc)<=d/2)
    for(const sign of [-1,1]){
      patch(bore,[0,3],(x,h)=>xyz(x,inner(x)+h,angle*deg+sign*offset(x,h,d)))
    }
  }
  for(const x of [tail,end])patch(fullAngles,[0,3],(a,h)=>xyz(x,inner(x)+h,a))
  if(half)for(const a of [0,Math.PI])patch(xs,[0,3],(x,h)=>xyz(x,inner(x)+h,a))
  mesh('穿舱孔壁与壳体剖口',trim)

  function band(label:string,profile:Pt[],m:T.Material){
    for(let i=0;i<profile.length;i++){
      const pair=[profile[i],profile[(i+1)%profile.length]]
      patch(fullAngles,[0,1],(a,k)=>xyz(pair[k][0],pair[k][1],a))
    }
    if(half)for(const a of [0,Math.PI]){
      const n=pos.length/3
      for(const [x,r] of profile)pos.push(...xyz(x,r,a))
      ix.push(n,n+1,n+2,n,n+2,n+3)
    }
    mesh(label,m)
  }
  band('尾部搭接环',[[tail+2,246],[tail+4,247],[tail+8,246.7],[tail+10,245.15]],trim)
  for(const k of [14,19,46,49]){
    const x=original[k],y=original[k+1],r=inner(x)+3,s=inner(y)+3,h=k===14?1.2:.7
    band('尾锥加强圈',[[x,r],[y,s],[y,s+h],[x,r+h]],k<20?deep:trim)
  }
  band('排气唇口',[[end-4,103],[end-4,104.5],[end,104.5],[end,103]],trim)
  return g
}
