import * as T from 'three'
import {State,stages,base,tail,end,palette} from './design'
import {slotField} from './plateFields'
import {returnMid} from './assembly'
import {dividerAt,foilEdge,hotWall,leafTop,mixerDims,moveTip,profile} from './mixer'
import {firstEdge,firstSeat} from './firstGate'
import {flowRouting} from './routing'
type Pt=[number,number]
function samples(n:number,f:(t:number)=>Pt){return Array.from({length:n+1},(_,j)=>f(j/n))}
const lerp=(a:number,b:number,u:number)=>a+u*(b-a)
function ease(u:number){
 const t=Math.min(1,Math.max(0,u))
 return t*t*(3-2*t)
}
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
// The last daughter passage is aligned to the gap between the R81
// collector and the R96 exchanger hoop. Keep its location stable as the
// three bypass gates move, and keep the merge ahead of the first tube bank.
function slotRoutes(){
 const returned=passage(0,128)
 const onward=stages.map((_,i)=>{
   const next=i+1<stages.length?mixerDims(i+1):null
   return passage(i,next?(next.inMid+next.inLow)/2:89.5)
 })
 return {returned,onward}
}
let slots:ReturnType<typeof slotRoutes>|undefined
function bezier(a:Pt,b:Pt,c:Pt,d:Pt){
 return samples(32,t=>{
   const u=1-t
   const coord=(j:number)=>a[j]*u*u*u+3*b[j]*u*u*t+3*c[j]*u*t*t+d[j]*t*t*t
   return [coord(0),coord(1)]
 })
}
// Downstream of the short first-stage return housing, bypass gas travels
// between exposed service pipes and the stack bore, below both linkages.
function bypassRuns(route:ReturnType<typeof flowRouting>,onward:ReturnType<typeof passage>[],local:boolean,tailOnly:boolean){
 const branches:Pt[][]=[]
 const r=60
 // The raised shoe exposes the back of the fixed lip. Pass between the two
 // edges, turn around the outside of the return bend and join the common run.
 if(route.bypass[0]){
   const x=stages[0].end,y=onward[0].outlet
   const g=(firstSeat+firstEdge(route.gates[0],true).x)/2
   const top=firstEdge(0).r,under=firstEdge(0,true).r
   const entry=bezier([0,y],[g*.55,y],[g,lerp(y,top,.55)],[g,top])
   const turn=bezier([g,under],[g+6,under],[39,124],[42,117])
   const outlet=bezier([42,117],[51,96],[55,r],[85,r])
   branches.push([...entry,...turn,...outlet.slice(1)].map(([u,v])=>[x+u,v]))
 }
 if(local){
   if(branches.length)branches[0].push([stages[1].x,r])
   return branches
 }
 for(let k=1;k<route.gates.length;k++){
   if(!route.bypass[k])continue
   const value=route.gates[k],i=k+1,d=mixerDims(i)
   const tip=moveTip(i,value),lip=moveTip(i,0)
   const roof=(x:number)=>hotWall(d,x,value)-(2-.8*ease((x-d.mixed)/d.diffuser))*Math.min(1,(x-lip.x)/5)
   // Follow the gap between the moving leaf and the fixed diffuser.
   const neck=samples(32,t=>{
     const x=lerp(lip.x,tip.x,t)
     return [x,lerp(leafTop(d,x,value),roof(x),.36)]
   })
   const from:Pt=[0,onward[i-1].outlet],y=neck[0][1]
   const entry=bezier(from,[lip.x*.4,from[1]],[lip.x*.62,y],neck[0])
   const throat=neck.at(-1)!,part=(throat[1]-r)/(roof(tip.x)-r)
   const out=samples(42,t=>{
     const x=tip.x+50*t
     return [x,lerp(r,roof(x),part*(1-ease(t)))]
   })
   branches.push([...entry,...neck.slice(1),...out.slice(1)].map(([x,y])=>[d.start+x,y]))
 }
 if(!branches.length)return branches
 const x0=tailOnly?tail-90:branches[0].at(-1)![0]
 const run=samples(60,t=>[lerp(x0,tail-4,t),r])
 const last=onward[3].outlet
 const join=bezier([tail-4,r],[tail+8,r],[tail+5,last],[tail+14,last])
 return [...(tailOnly?[]:branches),[...run,...join.slice(1)]]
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
 const route=flowRouting(s)
 const local=s.mode==='return'||s.step===1
 const {cold,hot,mix,exhaust,bypass}=palette
 const {returned,onward}=slots??=slotRoutes()
 if(s.step!==3){
  const first=stages[0],a=first.end
  if(route.returning&&s.step!==2){
   const d=mixerDims(0),p=profile(d,d.lead)
   const low=returnMid(d.lead), high=(p.inner+p.divider-d.splitterHalf)/2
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
  for(let i=s.step===2?1:0;i<(local?2:4);i++){
    const d=mixerDims(i),x=d.start+d.lead
    const opening=route.gates[i-1]??0
    const mixed=route.mixed[i],inletGas=mixed?mix:cold
    // The section plane passes through the valley of each moving foil.
    const edge=d.variable?foilEdge(d,opening,-1):{x:d.throat,r:d.split}
    const length=edge.x-d.lead
    const prev=stages[i-1]
    const toe=d.collector?firstEdge(opening):null
    // Use the raised leaf as the continuation of the diffuser on the
    // through-flow side. Keep the bypass on the opposite side of the lip.
    const floorAt=(u:number)=>toe&&u<toe.x?lerp(d.inLow,toe.r,ease(u/toe.x)):hotWall(d,u,d.variable?0:opening)
    const count=64,track:Pt[]=[],upstream:Pt[]=[]
    for(let j=0;j<=count;j++){
      const u=j===count?edge.x:d.lead+length*j/count,p=profile(d,u)
      const divider=j===count?edge.r:d.variable?dividerAt(d,u,opening,-1):p.divider
      track.push([d.start+u,lerp(divider,p.outer,.5)])
      const foil=d.variable?divider:divider-lerp(d.splitterHalf,.39,ease((u-d.lead)/d.foilLength))*ease((d.throat-u)/3)
      upstream.push([d.start+u,lerp(floorAt(u),foil,.5)])
    }
    const inlet=track[0][1],run=prev?prev.span*.86:118
    const approach=(dx:number)=>inlet+(prev?prev.outerAt(prev.span-dx)-prev.ro:dx*.028)
    line(cold,[[x-run,approach(run)],[x-48,approach(48)],[x-14,approach(14)],...track],true)
    if(mixed){
      if(prev)upstream[0][1]=onward[i-1].outlet
      line(hot,upstream,true)
    }
    const last=local&&i===1
    const floor=floorAt(edge.x),gap=profile(d,edge.x).outer-floor
    for(const stream of mixed?[track,upstream]:[track]){
      const part=(stream.at(-1)![1]-floor)/gap
      line(inletGas,samples(30,t=>{
        const u=lerp(edge.x,d.mixed,t)
        return [d.start+u,lerp(floorAt(u),profile(d,u).outer,lerp(part,.5,ease(t)))]
      }),true)
    }
    const channels=i===0&&route.returning?[returned,onward[0]]:[onward[i]]
    for(const {points,fraction} of channels){
      const path=samples(40,t=>{
        const u=d.mixed+t*(d.pack-d.mixed)
        return [d.start+u,lerp(floorAt(u),profile(d,u).outer,lerp(.5,fraction,ease((u-d.mixed)/d.diffuser)))]
      })
      if(!last){
        const x=d.end-52,k=points.findIndex(pt=>pt[0]>=x)
        const a=points[k-1],b=points[k]
        const joint:Pt=[x,lerp(a[1],b[1],(x-a[0])/(b[0]-a[0]))]
        path.push(...points.slice(1,k),joint)
        line(hot,[joint,...points.slice(k)],true)
      }
      line(inletGas,path,true)
    }
  }
 }
 if(!local){
  const r=onward[3].outlet
  if(s.step!==2){
   line(hot,[[tail,r],[tail+14,r],[tail+36,r],[tail+68,r]],true)
   line(exhaust,[[tail+68,r],[tail+81,r],[tail+144,124],[end-3,128],[end+52,119]])
  }else if(route.bypass.some(Boolean))line(hot,[[tail,r],[tail+14,r]],true)
 }
 for(const branch of bypassRuns(route,onward,local,s.step===3))line(bypass,branch,true)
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
