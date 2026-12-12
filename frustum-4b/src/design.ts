export const labels=['一级','二级','三级','四级','五级'];
export const fanD=1200, envelopeD=600
export const cells=408, holes=96, length=48, pair=174, span=pair*4
export const starts=Array.from({length:8},(_,j)=>Math.floor(j/2)*pair+(j%2?108:18))
export const base=700, pack=560, pitch=pack+span+104, tail=base+4*pitch+pack+span
export const stageX=(i:number)=>base+i*pitch
export const stages=labels.map((name,i)=>({name,x:stageX(i),ri:115+i*2.5,ro:245+i*2.5,r:220+i*2.5}))
export const openArea=Math.PI*(fanD**2-envelopeD**2)/4e6
export type Mode='overview'|'return'|'ejector'|'stack'|'flow'
export type Lens='assembly'|'sector'|'lobes'|'ring'|'plate'|'holes'
export type Pose='iso'|'side'|'end'
export type Layers={nacelle:boolean, compressorCase:boolean, casing:boolean, mix:boolean, cells:boolean, pipes:boolean}
export type State={mode:Mode,lens:Lens,pose:Pose,idx:number,cool:boolean,half:boolean,arrows:boolean,layers:Layers,reset:number,playing:boolean,speed:number,step:number}
export const palette={cold:'#167ed0',hot:'#df6422',mix:'#008b80',exhaust:'#7960b4',thrust:'#168eab'}
export const layerNames:Record<keyof Layers,string>={nacelle:'前端短机匣',compressorCase:'压气机锥壳',casing:'集气腔与导流罩',mix:'波瓣引射器',cells:'四对并联短堆',pipes:'中心管路'}
export const defaults:Layers={nacelle:true,compressorCase:true,casing:true,mix:true,cells:true,pipes:true}
export const phases=['全程','一级回流','级间掺混','分级排气']
export const descriptions=[
 '风扇外圈气流向后推进。内侧分出五路新风，分别与回流或上一级热气掺混。',
 '一级前两对短堆的热气沿内侧环道折返，在入口与新风汇合。后侧热气送往二级。',
 '新风经过环缝加速，带动上一级热气穿过波瓣尾缘。掺混后经扩压段送入各对短堆的布气腔。',
 '二至四级的余气和五级的全部排气经各自的外周出口向后排入推进主流。'
]
export function operating(i:number,cool:boolean) {
 const low=i===4&&cool
 return {cold:low?'1.236':'0.969',hot:low?'0.702':'0.969',ratio:low?'0.568':'1.000',tin:low?'13.7':'23.7',tout:low?'50':'60',
   vent:i===0?'0':i===4?'1.939':i===3&&cool?'1.236':'0.969',
   total:cool?'5.113':'4.846'}
}

