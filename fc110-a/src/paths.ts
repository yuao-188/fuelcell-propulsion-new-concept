import * as T from 'three'
import {State,stages,base,tail,end,palette,inletOffset} from './design'
import {mixerDims,profile} from './mixer'
type Pt=[number,number]
function samples(n:number,f:(t:number)=>Pt){return Array.from({length:n+1},(_,j)=>f(j/n))}
const lerp=(a:number,b:number,u:number)=>a+u*(b-a)
export function paths(s:State){
 const lines:{points:T.Vector3[],color:string,xy:number[][]}[]=[]
 function line(color:string,pts:Pt[]){
  for(const sign of [1,-1]){
   const curve=new T.CatmullRomCurve3(pts.map(([x,r])=>new T.Vector3(x,sign*r,.3)))
   lines.push({color,points:curve.getSpacedPoints(Math.max(32,Math.ceil(curve.getLength()/4))),xy:[]})
  }
 }
 const local=s.mode==='return'||s.step===1
 const {cold,hot,mix,exhaust}=palette
 if(s.step!==3){
  const first=stages[0],a=first.end
  if(s.step!==2)line(hot,[[a-20,128+first.liftAt(first.span-20)],[a,128],[a+11,121],[a+10,102],[a+6,92],[a-4,87],
    ...samples(10,t=>[a-16-t*(first.span-16),87+first.liftAt((1-t)*(first.span-16))/2]),
    ...samples(15,t=>{
      const u=first.pack-(.0625+.9375*t)*(first.pack-first.mixed)
      return [base+u,87+inletOffset(first,u)/2]
    }),[base+50,87],...samples(24,t=>[base+40-27*Math.sin(t*Math.PI),124-37*Math.cos(t*Math.PI)])])
  for(let i=0;i<(local?2:4);i++){
    const d=mixerDims(i),x=d.start+d.lead
    const prop=(side:number)=>samples(24,t=>{
     const p=profile(d,d.lead+t*45)
     return [x+t*45,side?lerp(p.inner,p.divider,.5):lerp(p.divider,p.outer,.5)]
    })
    const track=prop(0)
    const inlet=track[0][1]
    // Follow the enlarged upstream skin without clipping it before the lip.
    const prev=stages[i-1]
    const approach=(dx:number)=>prev?prev.outerAt(prev.span-dx)+(inlet-prev.ro)+dx*.025:inlet
    line(cold,[[i?x-228:base-92,approach(228)],[x-62,approach(62)],[x-14,approach(14)],...track])
    line(hot,prop(1))
    const last=local&&i===1
    for(const y of [(d.hi+d.split)/2,(d.lo+d.split)/2])
      line(mix,[[x+45,y],[x+50,lerp(y,d.r,.15)],[x+60,lerp(y,d.r,.85)],[x+65,d.r]])
    // Split in the open distribution plenum, then follow the axial slots.
    const next=i===3?null:mixerDims(i+1)
    const through=next?(next.inMid+next.inLow)/2:158
    for(const exit of !i&&s.step!==2?[128,through]:[through]){
      const fraction=(exit-d.ri-1.2)/(d.ro-d.ri-2.4)
      const path=samples(40,t=>{
        const u=d.mixed+t*(d.pack-d.mixed),p=profile(d,u)
        const q=Math.min(1,(u-d.mixed)/d.diffuser)
        return [d.start+u,lerp(p.inner,p.outer,.5+(fraction-.5)*q*q*(3-2*q))]
      })
      const stream=(beforeEnd:number):Pt=>[d.end-beforeEnd,d.radialAt(d.span-beforeEnd,fraction)+1.2*(1-2*fraction)]
      if(!last)path.push(stream(d.span-14),stream(d.span*.5),stream(52))
      line(mix,path)
      if(!last)line(hot,exit===128?[stream(52),stream(36),stream(20)]:[stream(52),stream(36),stream(20),stream(0)])
    }
  }
 }
 if(!local&&s.step!==2){
  for(const r of [158]){
   line(hot,[[tail,r],[tail+36,r],[tail+68,r]])
   line(exhaust,[[tail+68,r],[tail+97,r],[tail+144,151],[end-3,128],[end+52,119]])
  }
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
    for(let j=(Math.max(time,0)*29)%23;j<p.length-1;j+=23){
      const k=Math.floor(j),t=j-k
      const x=lerp(p[k][0],p[k+1][0],t),y=lerp(p[k][1],p[k+1][1],t)
      ctx.beginPath();ctx.arc(x,y,3.2,0,Math.PI*2);ctx.fill()
    }
   }
   ctx.restore()
  }
 }
}
