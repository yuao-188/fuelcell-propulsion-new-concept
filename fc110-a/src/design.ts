// Scheme C, all axial stations and radii in mm. Keep one source of truth for
// the model, inlet lips, branch bores, camera targets and dimension tables.
export const fanD=1200, base=444, splitD=500, wrap=4
export const labels=['一级','二级','三级','四级']
export const shortFraction=.4462
// The short mounting flange begins at the motor's rear face (x=438).
// Enlarge the central sleeve only over the impeller and diffuser.
export const compressor={eye:base+39,bladeD:132,diffuserD:156,eyeD:70,rootD:30,exit:base+174,seatR:160,sleeveRi:91.6,sleeveRo:94}
export const drive={vents:12,shaftR:22,slotLo:37,slotHi:61,front:248,rear:411}
const layout=[
 // OD, ID, length, upstream length, inlet rows, active area (cm²), cells, slot height, cold throat
 [362,212.48,139.31,190.19,41,461.4,446,1.76,7.02],
 [389,148,110.96,162.98,66,695.2,407,1.78,8.94],
 [435,148,185.95,164.24,79,898.9,421,1.85,12.82],
 [482,148,181.98,205.62,92,1130.4,442,1.90,13.74]
]
export const stages=layout.map(([od,id,span,pack,holes,area,n,height,slot],i)=>{
 const start=base+layout.slice(0,i).reduce((sum,row)=>sum+row[2]+row[3],0)
 const x=start+pack,ri=id/2,ro=od/2,r=(ri+ro)/2
 const step=i?(od-layout[i-1][0])/2:0, netStep=i?step-wrap:0
 const lead=i?0:40, diffuser=[85.19,82.98,84.24,92.90][i]
 const hoodLead=i?24:0, dividerDrop=i?5:0
 const innerAt=(_u:number)=>ri,outerAt=(_u:number)=>ro
 const radialAt=(_u:number,f:number)=>ri+(ro-ri)*f
 const liftAt=(_u:number)=>0
 const width=area*100/(n*holes*height)
 return {name:labels[i],x,start,ri,ro,r,span,slope:0,rise:0,frontRi:ri,frontRo:ro,midR:r,liftAt,innerAt,outerAt,
  outerLiftAt:liftAt,outerSlope:0,outerRise:0,radialAt,end:x+span,pack,nominal:span,step,netStep,hoodLead,dividerDrop,area,
  holes,outletHoles:holes*2,n,width,height,slot,lead,diffuser,throat:lead+45,mixed:lead+65}
})
export const tail=stages[3].end,heatEnd=tail+100,nozzleX=heatEnd,fairingX=tail+150,end=nozzleX+115
export const coolingLength=tail-base, stackLength=stages.reduce((s,d)=>s+d.span,0)
export const exhaustR=stages[3].ro
export const largestStackD=Math.max(...stages.map(d=>2*d.ro))
export const clampRise=1.35
export const envelopeD=largestStackD+2*wrap
export const openArea=Math.PI*(fanD**2-splitD**2)/4e6
export type Mode='overview'|'front'|'pair'|'return'|'ejector'|'single'|'flow'|'gas'|'heat'
export type Lens='assembly'|'sector'|'lobes'|'ring'|'near'|'split'|'heat'|'connections'|'separator'|'diagram'|'wheel'|'join'|'buffer'|'fan'|'web'|'nozzle'
export type Pose='iso'|'side'|'end'
export const layerNames={nacelle:'风扇短涵道',fan:'轴流风扇',stator:'出口静叶与安装环',motor:'主电机',inlet:'电机后集气腔',adapter:'电机后法兰',compressor:'离心叶轮与驱动电机',compressorCase:'扩压器与集气腔',tailDuct:'换热段筒壁',casing:'冷侧导流壁与唇口',mix:'波瓣隔板与热侧内壁',cells:'环形电堆',pipes:'中心体与一级回流壁',lines:'反应气管路与换热器',nozzle:'固定短喷口'}
export type Layers=Record<keyof typeof layerNames,boolean>
export const defaults=Object.fromEntries(Object.keys(layerNames).map(k=>[k,true])) as Layers
export const packLayers={body:'环形电堆',fairing:'冷侧导流壁',foil:'波瓣隔板',duct:'热侧内壁'}
export type PackLayers=Record<keyof typeof packLayers,boolean>
export const visiblePack:PackLayers={body:true,fairing:true,foil:true,duct:true}
export type State={packs:PackLayers[],transparent:boolean,services:boolean[],mode:Mode,lens:Lens,pose:Pose,idx:number,half:boolean,traces:boolean,layers:Layers,reset:number,playing:boolean,speed:number,step:number}
export const palette={cold:'#0b82cf',hot:'#ed761f',mix:'#009584',exhaust:'#8656b5'}
export const phases=['完整气路','一级自回流','逐级掺混','尾段换热']
