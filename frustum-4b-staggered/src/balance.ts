import {stages,cruise,length,gross,holes,short,long,net,collection} from './design'

// Lumped, steady control volumes. Pressures in Pa relative to ambient.
// Fixed nozzle METAL areas are sized once at the reference velocities. The
// solver does not reimpose the design flows or the two recirculation fractions.
const {cold:Tint,hot:Tref,cp}=cruise
const rhoCold=.65,rhoHot=.50,rhoHole=.52,rhoMix=.56
const ambient=47181,rhoAir=.6597,sweep=Math.PI*(1.2**2-.242**2)/4
export const assumptions={shaft:25000,fanEfficiency:.83,recovery:.88,lossMix:.10,diffuser:.60,
 check:12,manifold:95,entry:3,tailArea:Math.PI*(.1**2-.022**2)*.94}
export function channels(i:number,m=stages[i].total,n=holes){
 const area=n*stages[i].n*1e-6,v=m/(rhoHole*area),mu=1.92e-5
 const re=rhoHole*v*.001/mu
 return {v,area,re,loss:28.455*mu*v*length*1000+assumptions.entry*rhoHole*v*v/2}
}
function ringLoss(m:number,r0:number,r1:number,L:number,K:number){
 const A=Math.PI*(r1*r1-r0*r0)*1e-6*.85
 return (.04*L/(.002*(r1-r0))+K)*m*m/(2*rhoHot*A*A)
}
export const returnLoss=[ringLoss(short,59,80,.22,3),ringLoss(long,41,56,1.30,4)]
const sq=(x:number)=>x*x
const root=(x:number)=>Math.sqrt(Math.max(0,x))
const norm=(v:number[])=>Math.max(...v.map(Math.abs))
function linear(A:number[][],b:number[]){
 const c=A.map((row,i)=>[...row,b[i]]),n=c.length
 for(let j=0;j<n;j++){
  let k=j
  for(let i=j+1;i<n;i++)if(Math.abs(c[i][j])>Math.abs(c[k][j]))k=i
  ;[c[j],c[k]]=[c[k],c[j]]
  const d=c[j][j]
  if(Math.abs(d)<1e-13)throw Error('Singular operating point')
  for(let i=j;i<=n;i++)c[j][i]/=d
  for(let i=0;i<n;i++)if(i!==j){
   const f=c[i][j]
   for(let m=j;m<=n;m++)c[i][m]-=c[j][m]*f
  }
 }
 return c.map(row=>row[n])
}
export const pickupArea=(r:number)=>Math.PI*(r*r-59**2)*1e-6
// One entrance velocity head, relative to the reference R74 lip.
// Keep the other bend, valve and distributed losses at the reference fit.
export function openingLoss(r:number){
 const q=(R:number)=>sq(long/(.85*pickupArea(R)))/(2*rhoHot)
 return returnLoss[1]+q(r)-q(74)
}
export function operatingPoint(speed=100, shaft=assumptions.shaft, extra=0,radius=74){
 const a=assumptions
 const branchLoss=openingLoss(radius)+extra
 const fanAir=rhoAir*sweep*speed
 const ram=ambient*(Math.pow(1+speed**2/(2*cp*249.15),3.5)-1)
 const fanHead=shaft*a.fanEfficiency*rhoAir/fanAir
 const supply=a.recovery*ram+fanHead
 const nozzle=stages.map(s=>({c:s.fresh/rhoCold/95.47,h:s.hot/rhoHot/29}))
 // 5 suction pressures, 5 stack outlet total pressures, tail total and
 // common secondary plenum total. Branch capacities include the two seats.
 function evaluate(p:number[]){
  const po=p.slice(5,10),tail=p[10],header=p[11]
  const sr=short*root((po[0]-header-a.check)/returnLoss[0])
  const lr=long*root((tail-header-a.check)/branchLoss)
  const ex=a.tailArea*root(2*rhoHot*tail)
  const rows=stages.map((s,i)=>{
    const ps=p[i],v1=root(2*.92*(supply-ps)/rhoCold)
    const v2=root(2*((i?po[i-1]:header)-ps)/(rhoHot*(i?1.25:1)))
    const {c,h}=nozzle[i],fresh=rhoCold*c*v1,hot=rhoHot*h*v2,total=fresh+hot
    const v3=total/(rhoMix*(c+h)),q=rhoMix*sq(v3)/2
    const mix=ps+(fresh*v1+hot*v2-total*v3)/(c+h)-a.lossMix*q
    const chamber=mix+a.diffuser*q
    const dp=channels(i,total).loss+a.manifold*sq(total/s.total)
    // Separate outlets to the common tail. Loss coefficient at the scheduled
    // branch flow includes turning, merge and throughflow along the inner bore.
    const vent=i===0?sr:s.vent*root((po[i]-tail)/[1,145,125,103,75][i])
    return {ps,fresh,hot,total,vent,mix,chamber,dp,out:po[i]}
  })
  const residual=rows.map((r,i)=>r.chamber-r.dp-po[i])
  for(let i=0;i<5;i++)residual.push(3000*(rows[i].total-rows[i].vent-(rows[i+1]?.hot||0)))
  residual.push(3000*(rows.slice(1).reduce((z,v)=>z+v.vent,0)-lr-ex),3000*(sr+lr-rows[0].hot))
  return {rows,sr,lr,ex,tail,header,residual}
 }
 let p=[-70,-40,-40,-40,-40,310,348,322,309,275,199,142]
 for(let it=0;it<100;it++){
  const r=evaluate(p).residual
  if(norm(r)<1e-6)break
  const cols=p.map((v,i)=>{const pp=p.slice();pp[i]=v+.0005
   return evaluate(pp).residual.map((q,j)=>(q-r[j])/.0005)})
  const step=linear(r.map((_,j)=>cols.map(col=>col[j])),r)
  let scale=1
  while(scale>1e-7&&norm(evaluate(p.map((q,j)=>q-scale*step[j])).residual)>=norm(r))scale*=.5
  p=p.map((q,j)=>q-scale*step[j])
 }
 const v=evaluate(p),{rows,sr,lr,tail,header}=v
 // Solve the two recycles in enthalpy space, including their feedback to all five inlets.
 let out=rows.map(()=>Tref),tailT=Tref,ins=rows.map(()=>0)
 for(let it=0;it<150;it++){
  ins=rows.map((r,i)=>(r.fresh*Tint+(i?r.hot*out[i-1]:sr*out[0]+lr*tailT))/r.total)
  out=rows.map((r,i)=>ins[i]+1000*stages[i].heat/(cp*r.total))
  tailT=rows.slice(1).reduce((z,r,j)=>z+r.vent*out[j+1],0)/(v.ex+lr)
 }
 const flow=rows.reduce((x,r)=>x+r.fresh,0)
 const heatKW=cp*v.ex*(tailT-Tint)/1000
 const massError=Math.abs(v.ex-flow),heatError=Math.abs(heatKW-gross*cruise.reject)
 const peak=Math.max(...out),available=gross*(Tref-Tint)/(peak-Tint)
 const valid=norm(v.residual)<.005&&heatError<.0001&&massError<1e-6&&rows.every(r=>r.total>0&&r.fresh>0)
 const sf=sr/rows[0].total,lf=lr/rows[0].total
 // Ideal pressure-matched streams, secondary air exiting the tail is counted once.
 const drive=Math.sqrt(sq(speed)+2*a.fanEfficiency*shaft/fanAir)
 const bypass=(fanAir-flow)*(drive-speed),cooling=v.ex*(v.ex/(rhoHot*a.tailArea)-speed)
 return {...v,area:a.tailArea,branchLoss,valid,ram,supply,fanHead,fanAir,ins,out,tailT,flow,sf,lf,heatKW,massError,heatError,peak,available,
   shaftMargin:gross-shaft/.94/1000,thrust:bypass+cooling,drive,shortHead:rows[0].out-header,longHead:tail-header}
}
export const targets={mass:collection-long-net,heat:net*cp*(Tref-Tint)/1000-gross*cruise.reject}
export const point=operatingPoint()
