import * as T from 'three'
import {State,stages,base,tail,end,palette} from './design'
import {slotField} from './plateFields'
import {returnMid} from './assembly'
import {mixerDims,profile} from './mixer'
type Pt=[number,number]
function samples(n:number,f:(t:number)=>Pt){return Array.from({length:n+1},(_,j)=>f(j/n))}
const lerp=(a:number,b:number,u:number)=>a+u*(b-a)
// Select the daughter closest to the receiving hot passage. Sample the
// exact stations used by the bifurcating slots, including their curved
// setbacks around the corner galleries.
function passage(i:number,target:number){
 const d=stages[i],f=slotField(i)
 const n=Math.floor(2*(target-d.ri-f.edge)/f.pitchAt(d.span))
 const row=Math.floor(n/2)
 const stream=(x:number):Pt=>{
   const {low,a,b,high}=f.section(x).rows[row]
   return [d.x+x,d.innerAt(x)+(n%2?(b+high):(low+a))*.5]
 }
 const inlet=stream(0)[1], outlet=stream(d.span)[1]
 const fraction=(inlet-d.frontRi-f.edge)/(f.breadth-2*f.edge)
 return {fraction,outlet,points:f.stations.map(stream)}
}
export function paths(s:State){
 const lines:{points:T.Vector3[],color:string,xy:number[][],distance:number[]}[]=[]
 function line(color:string,pts:Pt[],straight=false){
  for(const sign of [1,-1]){
   let points=pts.map(([x,r])=>new T.Vector3(x,sign*r,.3))
   if(!straight){
     const curve=new T.CatmullRomCurve3(points)
     points=curve.getSpacedPoints(Math.max(32,Math.ceil(curve.getLength()/4)))
   }
   const distance=[0]
   for(let j=1;j<points.length;j++)distance.push(distance[j-1]+points[j-1].distanceTo(points[j]))
   lines.push({color,points,distance,xy:[]})
  }
 }
 const local=s.mode==='return'||s.step===1
 const {cold,hot,mix,exhaust}=palette
 const returned=passage(0,128)
 const onward=stages.map((_,i)=>{
   const next=i+1<stages.length?mixerDims(i+1):null
   return passage(i,next?(next.inMid+next.inLow)/2:158)
 })
 if(s.step!==3){
  const first=stages[0],a=first.end
  if(s.step!==2){
   const d=mixerDims(0),p=profile(d,d.lead)
   const low=returnMid(d.lead), high=(p.inner+p.divider)/2
   line(hot,[[a,returned.outlet],[a+9,126],[a+15,120],[a+19,111],[a+20,102],[a+18,94],[a+12,86],[a,returnMid(a-base)],
    ...samples(10,t=>{
      const x=lerp(a-16,first.x,t)
      return [x,returnMid(x-base)]
    }),
    ...samples(48,t=>{
      const u=lerp(first.pack,d.lead,(1+48*t)/50)
      return [base+u,returnMid(u)]
    }),
    ...samples(32,t=>[base+d.lead-27*Math.sin(t*Math.PI),lerp(low,high,.5-.5*Math.cos(t*Math.PI))])])
  }
  for(let i=0;i<(local?2:4);i++){
    const d=mixerDims(i),x=d.start+d.lead
    const prop=(side:number)=>samples(24,t=>{
     const p=profile(d,d.lead+t*d.foilLength)
     return [x+t*d.foilLength,side?lerp(p.inner,p.divider,.5):lerp(p.divider,p.outer,.5)]
    })
    const track=prop(0)
    const inlet=track[0][1]
    const prev=stages[i-1],run=prev?prev.span*.86:118
    const approach=(dx:number)=>inlet+(prev?prev.outerAt(prev.span-dx)-prev.ro:dx*.028)
    line(cold,[[x-run,approach(run)],[x-48,approach(48)],[x-14,approach(14)],...track])
    const upstream=prop(1)
    if(prev)upstream[0][1]=onward[i-1].outlet
    line(hot,upstream)
    const last=local&&i===1
    const exit=profile(d,d.mixed),centre=(exit.inner+exit.outer)/2
    for(const y of [(d.hi+d.split)/2,(d.lo+d.split)/2])
      line(mix,samples(14,t=>[x+d.foilLength+t*d.initialMix,lerp(y,centre,t*t*(3-2*t))]),true)
    for(const channel of !i&&s.step!==2?[returned,onward[i]]:[onward[i]]){
      const {points,fraction}=channel
      const path=samples(40,t=>{
        const u=d.mixed+t*(d.pack-d.mixed),p=profile(d,u)
        const q=Math.min(1,(u-d.mixed)/d.diffuser)
        return [d.start+u,lerp(p.inner,p.outer,.5+(fraction-.5)*q*q*(3-2*q))]
      })
      if(!last){
        const x=d.end-52,k=points.findIndex(pt=>pt[0]>=x)
        const a=points[k-1],b=points[k]
        const joint:Pt=[x,lerp(a[1],b[1],(x-a[0])/(b[0]-a[0]))]
        path.push(...points.slice(1,k),joint)
        line(hot,[joint,...points.slice(k)],true)
      }
      line(mix,path,true)
    }
  }
 }
 if(!local&&s.step!==2){
  const r=onward[3].outlet
  line(hot,[[tail,r],[tail+36,r],[tail+68,r]])
  line(exhaust,[[tail+68,r],[tail+97,r],[tail+144,151],[end-3,128],[end+52,119]])
 }
 return {
  project(camera:T.Camera,w:number,h:number){
   for(const l of lines)l.xy=l.points.map(pt=>{const p=pt.clone().project(camera);return [(1+p.x)*w/2,(1-p.y)*h/2]})
  },
  update(ctx:CanvasRenderingContext2D,time:number,w:number,h:number){
   ctx.clearRect(0,0,w,h)
   ctx.save();ctx.lineCap='round';ctx.lineJoin='round'
   for(const l of lines){
    const p=l.xy
    if(p.length<2)continue
    ctx.beginPath();ctx.moveTo(p[0][0],p[0][1])
    for(const [x,y] of p)ctx.lineTo(x,y)
    ctx.strokeStyle='#f7fcff83';ctx.lineWidth=3.7;ctx.stroke()
    ctx.fillStyle=ctx.strokeStyle=l.color;ctx.lineWidth=2;ctx.stroke()
    // Uniform motion despite the denser sampling at rounded slot noses.
    const d=l.distance
    const length=d[d.length-1],unit=length/Math.max(32,Math.ceil(length/4))
    let k=0
    for(let j=((Math.max(time,0)*29)%23)*unit;j<length;j+=23*unit){
      while(d[k+1]<=j)k++
      const t=(j-d[k])/(d[k+1]-d[k])
      const x=lerp(p[k][0],p[k+1][0],t),y=lerp(p[k][1],p[k+1][1],t)
      ctx.beginPath();ctx.arc(x,y,3.2,0,Math.PI*2);ctx.fill()
    }
   }
   ctx.restore()
  }
 }
}
