// Distances in mm from the nose. The reference report starts at the first inlet.
export const fanD=1200, base=654, tail=base+1894.88, heatEnd=tail+100, nozzleX=heatEnd, fairingX=tail+150, end=nozzleX+115
// Only the outer generator is enlarged. The bore, port sleeve and axial
// interfaces retain their previous dimensions along the entire stack.
export const outerScale=1.10, innerAngle=4
const slope=Math.tan(innerAngle*Math.PI/180), outerSlope=slope*outerScale
export const outerAngle=Math.atan(outerSlope)*180/Math.PI
export const labels=['一级','二级','三级','四级']
export const shortFraction=.4462
export const stages=labels.map((name,i)=>{
 const start=base+[0,462.15,880.44,1368.67][i]
 const x=base+[190.19,625.13,1044.68,1574.29][i]
 const back=base+[462.15,880.44,1368.67,1894.88][i]
 const ri=i?74:106.24,ro=[385.08,397.81,416.67,444][i]*.5*outerScale
 const span=back-x, rise=slope*span
 const liftAt=(u:number)=>slope*(span-u)
 const outerLiftAt=(u:number)=>outerSlope*(span-u),outerRise=outerLiftAt(0)
 const innerAt=(u:number)=>ri+liftAt(u), outerAt=(u:number)=>ro+outerLiftAt(u)
 const radialAt=(u:number,f:number)=>innerAt(u)+(outerAt(u)-innerAt(u))*f
 const frontRi=innerAt(0),frontRo=outerAt(0),midR=radialAt(span/2,.5)
 const lead=i?0:40, diffuser=[85.19,82.98,84.24,92.90][i]
 return {name,x,start,ri,ro,r:(ri+ro)/2,span,slope,rise,frontRi,frontRo,midR,liftAt,innerAt,outerAt,outerLiftAt,outerSlope,outerRise,radialAt,end:back,pack:x-start,
  nominal:[271.96,255.31,323.98,320.58][i],holes:[32,46,61,66][i],n:[446,407,421,442][i],
  width:[2.427,2.444,1.982,2.018][i],height:1.6,slot:[7.02,8.94,12.82,13.74][i],
  lead,diffuser,throat:lead+45,mixed:lead+65}
})
// From the mixer outlet to the plate: zero slope at the mixing tube,
// tangent to the sloping bore at the stack face. Shared with the return liner.
export function inletOffset(d:typeof stages[number],x:number,outer=false){
 const length=d.pack-d.mixed, t=Math.max(0,Math.min(1,(x-d.mixed)/length))
 return (outer?d.outerSlope:d.slope)*t*t*(d.span*(3-2*t)+length*(1-t))
}
export const exhaustR=stages[3].ro
export const largestStackD=Math.max(...stages.map(d=>2*d.frontRo))
export const clampRise=1.35
export const envelopeD=largestStackD+2*clampRise
export const openArea=Math.PI*(fanD**2-envelopeD**2)/4e6
export type Mode='overview'|'front'|'pair'|'return'|'ejector'|'single'|'flow'|'gas'|'heat'
export type Lens='assembly'|'sector'|'lobes'|'ring'|'near'|'split'|'heat'|'connections'|'separator'|'diagram'|'wheel'|'join'|'fan'|'web'|'nozzle'
export type Pose='iso'|'side'|'end'
export const layerNames={nacelle:'风扇短涵道',fan:'轴流风扇',stator:'出口静叶与安装环',motor:'主电机',compressor:'离心叶轮与扩压器',compressorCase:'离心压气机外壳',tailDuct:'换热段筒壁',casing:'冷侧导流壁与唇口',mix:'波瓣隔板与热侧内壁',cells:'锥环电堆',pipes:'中心体与一级回流壁',lines:'反应气管路与换热器',nozzle:'固定短喷口'}
export type Layers=Record<keyof typeof layerNames,boolean>
export const defaults=Object.fromEntries(Object.keys(layerNames).map(k=>[k,true])) as Layers
export const packLayers={body:'锥环电堆',fairing:'冷侧导流壁',foil:'波瓣隔板',duct:'热侧内壁'}
export type PackLayers=Record<keyof typeof packLayers,boolean>
export const visiblePack:PackLayers={body:true,fairing:true,foil:true,duct:true}
export type State={packs:PackLayers[],transparent:boolean,services:boolean[],mode:Mode,lens:Lens,pose:Pose,idx:number,half:boolean,traces:boolean,layers:Layers,reset:number,playing:boolean,speed:number,step:number}
export const palette={cold:'#0b82cf',hot:'#ed761f',mix:'#009584',exhaust:'#8656b5'}
export const phases=['完整气路','一级自回流','逐级掺混','尾段换热']
