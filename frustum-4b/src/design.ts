export const labels=['一级','二级','三级','四级','五级'];
export const base=580, pitch=870, pack=490, span=292, tail=base+4*pitch+pack+span;
export const stageX=(i:number)=>base+i*pitch
export const stages=labels.map((name,i)=>({name,x:stageX(i),ri:260+i*10,ro:500+i*10,r:465+i*10,drop:[628,614,601,589,578][i]}))
export type Mode='overview'|'return'|'ejector'|'stack'|'flow'
export type Lens='assembly'|'sector'|'lobes'|'ring'|'plate'|'holes'
export type Pose='iso'|'side'|'end'
export type Layers={duct:boolean,nacelle:boolean, compressorCase:boolean, casing:boolean, mix:boolean, cells:boolean, pipes:boolean}
export type State={mode:Mode,lens:Lens,pose:Pose,idx:number,cool:boolean,half:boolean,arrows:boolean,layers:Layers,reset:number,playing:boolean,speed:number,step:number}
export const palette={cold:'#167ed0',hot:'#df6422',mix:'#008b80',exhaust:'#7960b4'}
export const layerNames:Record<keyof Layers,string>={nacelle:'前端短机匣',duct:'外涵参考罩 · Φ1360',compressorCase:'压气机锥壳',casing:'集气腔与导流罩',mix:'波瓣引射器',cells:'双短堆叠片',pipes:'中心管路'}
export const defaults:Layers={duct:false,nacelle:true,compressorCase:true,casing:true,mix:true,cells:true,pipes:true}
export const phases=['全程','一级回流','级间掺混','内环排出']
export const descriptions=[
 '风扇后的新风分别供给五级，热气经分流后参与掺混或排出。',
 '一级前侧短堆的热气沿夹层折返，在入口与新风汇合。后侧热气送往二级。',
 '新风经过环缝加速，带动上一级热气穿过波瓣尾缘。掺混后经扩压段送入中间布气腔。',
 '二至四级的余气和五级的全部排气进入内环，沿中心管外侧汇向尾部。'
]
export function operating(i:number,cool:boolean) {
 const low=i===4&&cool
 return {cold:low?'1.236':'0.969',hot:low?'0.702':'0.969',ratio:low?'0.568':'1.000',tin:low?'13.7':'23.7',tout:low?'50':'60',
   vent:i===0?'0':i===4?'1.939':i===3&&cool?'1.236':'0.969',
   total:cool?'5.113':'4.846'}
}

