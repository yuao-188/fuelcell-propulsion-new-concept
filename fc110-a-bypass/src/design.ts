// Steeper frustum variant. All axial stations and radii in mm. Single source for
// the model, inlet lips, branch bores, camera targets and dimension tables.
export const fanD=1200, base=444, splitD=500, wrap=4
export const labels=['一级','二级','三级','四级']
export const shortFraction=.4462
// Fixed annular splitter, measured from the first stack outlet.
export const splitter={gap:10,turnDepth:35,seat:36,barrelR:66.5,noseR:136.8,skinR:139}
// The short mounting flange begins at the motor's rear face (x=438).
// Enlarge the central sleeve only over the impeller and diffuser.
export const compressor={eye:base+39,bladeD:132,diffuserD:156,eyeD:70,rootD:30,exit:base+174,seatR:160,sleeveRi:91.6,sleeveRo:94}
export const drive={vents:12,slotLo:37,slotHi:61,front:248,rear:411}
const layout=[
 // Scheme C reference OD and ID, length, upstream length, inlet rows, area (cm²), cells, slot height, cold throat
 [362,212.48,139.31,190.19,41,461.4,446,1.76,7.02],
 [389,148,110.96,157.98,66,695.2,407,1.78,8.94],
 [435,148,185.95,159.24,79,898.9,421,1.85,12.82],
 [482,148,181.98,175.62,92,1130.4,442,1.90,13.74]
]
// Parallel inner and outer generators preserve the plate depth along each stack.
export const coneAngle=8.5
const slope=Math.tan(Math.PI*coneAngle/180)
// Anchor the first plate width, the two middle ODs and the original last
// inlet shoulder. Keep a common aft bore above the existing service tube.
const sections=layout.map(([od,id,span],i)=>{
 const ri=i===0?98.5:67.5
 const rise=slope*span
 const ro=i===0?ri+(od-id)/2
   :i===layout.length-1?(od+span*Math.tan(4*Math.PI/180))/2-rise
   :(od-rise)/2
 return {ri,ro,rise}
})
export const stages=layout.map(([,,span,pack,holes,area,n,height,slot],i)=>{
 const start=base+layout.slice(0,i).reduce((sum,row)=>sum+row[2]+row[3],0)
 const {ri,ro,rise}=sections[i]
 const x=start+pack,nominalRi=ri+rise/2,nominalRo=ro+rise/2,r=(nominalRi+nominalRo)/2
 const liftAt=(u:number)=>slope*(span-u)
 const innerAt=(u:number)=>ri+liftAt(u),outerAt=(u:number)=>ro+liftAt(u)
 const radialAt=(u:number,f:number)=>innerAt(u)+(ro-ri)*f
 const frontRi=innerAt(0),frontRo=outerAt(0)
 const step=i?frontRo-sections[i-1].ro:0,netStep=i?step-wrap:0
 // The three interstage foils share a longer trailing edge. Close the
 // diffuser before the next plate, keeping all stack stations fixed.
 const lead=i?0:40, foilLength=i?60:45, initialMix=i?10:20
 const throat=lead+foilLength, mixed=throat+initialMix
 const outletLand=i?22:0, diffuser=pack-outletLand-mixed
 const hoodLead=i?24:0, dividerDrop=i?5:0
 const width=area*100/(n*holes*height)
 return {name:labels[i],x,start,ri,ro,r,span,slope,rise,frontRi,frontRo,midR:r,liftAt,innerAt,outerAt,
  nominalRi,nominalRo,outerLiftAt:liftAt,outerSlope:slope,outerRise:rise,radialAt,end:x+span,pack,nominal:span,step,netStep,hoodLead,dividerDrop,area,
  holes,outletHoles:holes*2,n,width,height,slot,lead,foilLength,initialMix,throat,mixed,diffuser,outletLand}
})
// Sleeve under the two linked hot-gas bypasses. The service lines retain their bores.
export const serviceR=60
export const serviceWall=2.4
export const tail=stages[3].end,heatEnd=tail+100,nozzleX=heatEnd,fairingX=tail+150,end=nozzleX+115
export const coolingLength=tail-base, stackLength=stages.reduce((s,d)=>s+d.span,0)
export const exhaustR=stages[3].ro
export const largestStackD=Math.max(...stages.map(d=>2*d.frontRo))
export const clampRise=1.35
// Highest point of the chamfered screw head on a flat pressure-ring seat.
export const retainer={count:36,offset:4.25,capHeight:1.27,capRadius:1.78}
export const seatCos=Math.cos(Math.PI/(retainer.count*5))
export const screwTilt=Math.atan(slope*seatCos)
const screwRise=retainer.capHeight*Math.cos(screwTilt)+retainer.capRadius*Math.sin(screwTilt)
export const envelopeD=2*Math.max(...stages.map(d=>Math.max(d.frontRo+1.9,d.ro+wrap,
 (d.outerAt(retainer.offset)+clampRise-.35)*seatCos+screwRise)))
export const openArea=Math.PI*(fanD**2-splitD**2)/4e6
export type Mode='overview'|'front'|'pair'|'return'|'ejector'|'single'|'flow'|'gas'|'heat'
export type Lens='drive'|'assembly'|'sector'|'lobes'|'ring'|'near'|'split'|'heat'|'connections'|'separator'|'diagram'|'wheel'|'join'|'buffer'|'fan'|'web'
export type Pose='iso'|'side'|'end'
export const layerNames={nacelle:'风扇短涵道',fan:'轴流风扇',stator:'出口静叶与安装环',motor:'主电机',inlet:'电机后集气腔',adapter:'电机后法兰',compressor:'离心叶轮与驱动电机',compressorCase:'扩压器与集气腔',tailDuct:'换热段筒壁',casing:'冷侧导流壁与唇口',mix:'波瓣隔板与热侧内壁',cells:'圆台环形电堆',pipes:'中心体与一级回流壁',lines:'反应气管路与换热器',nozzle:'固定短喷口'}
export type Layers=Record<keyof typeof layerNames,boolean>
export const defaults=Object.fromEntries(Object.keys(layerNames).map(k=>[k,true])) as Layers
export const packLayers={body:'圆台环形电堆',fairing:'冷侧导流壁',foil:'波瓣隔板',duct:'热侧内壁'}
export type PackLayers=Record<keyof typeof packLayers,boolean>
export const visiblePack:PackLayers={body:true,fairing:true,foil:true,duct:true}
export type Openings=[number,number]
export type State={openings:Openings,sync:boolean,packs:PackLayers[],transparent:boolean,services:boolean[],mode:Mode,lens:Lens,pose:Pose,idx:number,half:boolean,traces:boolean,layers:Layers,reset:number,playing:boolean,speed:number,step:number}
export const palette={cold:'#0b82cf',hot:'#ed761f',mix:'#009584',exhaust:'#8656b5',bypass:'#c04948'}
export const phases=['完整气路','一级自回流','级间掺混与旁通','尾段换热']
