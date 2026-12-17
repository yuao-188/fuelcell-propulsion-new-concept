// SI for operating data. All CAD stations, radii and plate dimensions are in mm.
export const labels=['一级','二级','三级','四级','五级']
export const fanD=1200, envelopeD=560, base=900, pack=160, span=80, pitch=240, tail=1940, end=2150
// Downstream parts are dimensioned in the common module datum. Apply the new
// compressor outlet station once, to the complete installed assembly.
export const advance=86
export const installedX=(x:number)=>x-advance
export const openArea=Math.PI*(fanD**2-envelopeD**2)/4e6
export const stageX=(i:number)=>base+i*pitch
export const cells=[260,312,340,368,396],holes=130,length=Math.hypot(span,12)
export const cruise={cold:-18.6,hot:60,cp:1005,reject:.884,v:.67,j:.4,altitude:6000,speed:100}
export const plateW=110*70/100*cruise.j*cruise.v
const cold=cells.map(n=>plateW*n*cruise.reject/(cruise.cp*(cruise.hot-cruise.cold)))
export const short=.8*cold[0],long=.2*cold[0]
export const stages=labels.map((name,i)=>{
 const fresh=cold[i],total=2*fresh,send=cold[i+1]??0,ri=[92,108,118,128,138][i]
 return {name,x:stageX(i),ri,ro:ri+120,n:cells[i],r:ri+80,power:cells[i]*plateW/1000,
  fresh,hot:fresh,total,send,vent:total-send,heat:cells[i]*plateW/1000*cruise.reject}
})
export const net=cold.reduce((a,b)=>a+b,0)
export const collection=stages.slice(1).reduce((a,b)=>a+b.vent,0)
export const gross=stages.reduce((s,g)=>s+g.power,0)
export type Mode='overview'|'pair'|'return'|'ejector'|'single'|'flow'|'gas'|'pickup'
export type Lens='assembly'|'sector'|'lobes'|'ring'|'near'|'aft'|'heat'|'connections'|'separator'|'diagram'
export type Pose='iso'|'side'|'end'
export type Layers={nacelle:boolean,compressorCase:boolean,casing:boolean,mix:boolean,cells:boolean,pipes:boolean,lines:boolean}
export const packLayers={body:'锥环电堆',fairing:'进气罩与蒙皮',foil:'波瓣隔板',duct:'混合筒与扩压段'}
export type PackLayers=Record<keyof typeof packLayers,boolean>
export const visiblePack:PackLayers={body:true,fairing:true,foil:true,duct:true}
export type State={packs:PackLayers[],transparent:boolean,radius:number,offset:number,services:boolean[],mode:Mode,lens:Lens,pose:Pose,idx:number,cool:boolean,half:boolean,traces:boolean,layers:Layers,reset:number,playing:boolean,speed:number,step:number}
export const palette={cold:'#117ae0',hot:'#df671d',mix:'#018e7e',exhaust:'#7957bb',thrust:'#158ba6',long:'#d6344a'}
export const layerNames:Record<keyof Layers,string>={nacelle:'前端短涵道',compressorCase:'压气机锥壳',casing:'进气唇口与整流外皮',mix:'波瓣引射器',cells:'锥环电堆',pipes:'回流隔壁与导流内筒',lines:'反应气管路与预热器'}
export const defaults:Layers={nacelle:true,compressorCase:true,casing:true,mix:true,cells:true,pipes:true,lines:true}
export const phases=['全程','一级短回流','逐级掺混','中央汇流','尾端长回流']
export const descriptions=[
 '风扇外圈气流向后推进。每级独立取冷气，热气沿两个回路返回一级。',
 '一级热气约 40% 沿内孔折返，另 60% 进入二级波瓣引射器。',
 '每级冷气从外侧收敛喷口加速，引入上一级热气。两股气流在波瓣尾缘交错掺混。',
 '二至四级余气与五级全部尾气在中央环道汇合，净排气沿尾锥向后排出。',
 '尾端排气口上游抽取约 3% 的汇流气，经独立环道和止回阀返回一级吸气腔。'
]
