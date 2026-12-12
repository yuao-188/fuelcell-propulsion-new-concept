import {useEffect,useState,ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import {Aperture,Box,RefreshCw,Wind,Layers,Waypoints,RotateCcw,SlidersHorizontal,Maximize,Minimize,Pause,Play,Move3d,ChevronDown,BookOpen,X} from 'lucide-react'
import Viewer from './Viewer'
import Flow from './Flow'
import Projection from './Projection'
import {Mode,Lens,State,labels,stages,operating,defaults,palette,layerNames,phases,descriptions,fanD,envelopeD,openArea,cells,holes,length,span,pitch,tail} from './design'
import {mixerDims} from './mixer'
import './styles.css'
const tabs=[
 ['overview','整机总览',Box],['return','一级自回流',RefreshCw],['ejector','级间波瓣引射',Waypoints],['stack','电堆与流道',Layers],['flow','气流演示',Wind]
] as const
const address=()=>{const v=location.hash.slice(1);return tabs.find(t=>v===t[0])?.[0]||'overview'}
const init=(mode:Mode):State=>({mode,lens:mode==='ejector'?'sector':'assembly',pose:mode==='return'||mode==='flow'?'side':'iso',idx:mode==='ejector'?1:0,half:mode!=='overview',cool:true,arrows:mode==='return'||mode==='flow'||mode==='ejector',layers:defaults,reset:0,playing:true,speed:1,step:0})
function Seq({values,chosen,on,aria}:{values:string[];chosen:number;on:(i:number)=>void;aria:string}){
 return <div className="seq" role="group" aria-label={aria}>{values.map((v,i)=><button key={v} aria-pressed={i===chosen} onClick={()=>on(i)}>{v}</button>)}</div>
}
function Block({title,children}:{title:string,children:ReactNode}){return <section className="block"><h3>{title}</h3>{children}</section>}
function Facts({rows}:{rows:string[][]}){return <dl>{rows.map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>}
function Legend({omit=false}:{omit?:boolean}){return <div className="legend">{Object.values(palette).map((v,i)=>i>=3&&omit?null:<span key={i}><i style={{background:v}}/>{['新风','热气','掺混气','排气','推进主流'][i]}</span>)}</div>}
const opt:Partial<Record<Lens,string>>={assembly:'安装位置',sector:'轴向剖面',lobes:'波瓣尾缘',ring:'整环',plate:'单片',holes:'方孔近景'}
function App(){
 const [projection,showProjection]=useState(()=>location.hash==='#projection')
 function project(on:boolean){showProjection(on);if(on||location.hash==='#projection') history.replaceState(null,'',on?'#projection':'#overview')}
 const [s,set]=useState(()=>init(address())),[flat,setFlat]=useState(true),[large,expand]=useState(false),[about,show]=useState(false)
 const {mode:m,lens,idx:i,pose,half,layers,cool}=s
 const home=m==='overview',flow=m==='flow',rec=m==='return',stack=m==='stack',ej=m==='ejector',diagram=flow&&flat
 const patch=(v:Partial<State>)=>set(old=>({...old,...v}))
 function jump(next:Mode){set(prev=>({...init(next),cool:prev.cool,speed:prev.speed}));setFlat(true);expand(false);showProjection(location.hash==='#projection')}
 useEffect(()=>{
  function hash(){jump(address())}
  function escape(e:KeyboardEvent){if(e.key==='Escape'){show(false);expand(false);project(false)}}
  window.addEventListener('hashchange',hash);window.addEventListener('keydown',escape)
  return ()=>{window.removeEventListener('hashchange',hash);window.removeEventListener('keydown',escape)}
 },[])
 const d=mixerDims(i,cool),v=operating(i,cool),g=stages[i]
 const lenses:Lens[]=stack?['assembly','plate','holes']:['assembly','sector','lobes','ring']
 const projected=home&&projection
 const cut=!projected&&(lens==='assembly'||lens==='ring')
 const canFlow=(cut&&half||lens==='sector')&&!stack
 const title=projected?'迎风投影 · 尺寸对比':home?'涵道风扇与五级电堆':flow?(flat?'推进与冷却气路':'气流与三维剖面'):stack?g.name+({assembly:' · 四对短堆',plate:' · 双极板',holes:' · 冷却孔阵列'}[lens as 'assembly']||''):((i?labels[i-1]+' → '+labels[i]:'一级短回流')+' · '+opt[lens])
 const inspect=(l:Lens)=>patch({lens:l,pose:l==='assembly'&&!stack?'side':'iso',half:l!=='ring',arrows:!stack&&l!=='lobes'&&l!=='ring'})
 const pct=(a:number)=> (a*100/(Math.PI*2*d.R)).toFixed(2)
 const facts=home?[['风扇叶尖','Φ'+fanD+' mm'],['电堆内径','Φ230 – 250 mm'],['电堆外径','Φ490 – 510 mm'],['后段最大外径','约 Φ582 mm'],['后段控制外径','Φ'+envelopeD+' mm'],['外环投影面积','≥ '+openArea.toFixed(3)+' m²'],['电功率目标','5 × 80 kW'],...(!projected?[['总轴向长度',((tail+218)/1000).toFixed(2)+' m']]:[])]:
  stack?lens==='assembly'?[['内径 / 外径',g.ri*2+' / '+g.ro*2+' mm'],['单级堆段长度',span+' mm'],['并联排布','4 对 · 8 段'],['布气腔 / 集气腔','42 / 36 mm'],['两端集气腔','各 18 mm'],['方孔净面积',(8*cells*holes/1e6).toFixed(4)+' m²']]:
  [['单片径向宽度','130 mm'],['单孔净截面','1 × 1 mm'],['轴向孔长',length+' mm'],['孔距 / 肋宽','1.25 / 0.25 mm'],['每片冷却孔',holes+' 个'],['每段片数',cells+' 片']]:
  [['平均直径',2*d.R+' mm'],['冷气环缝 · 等效',pct(d.cold)+' mm'],['热气通道 · 等效',pct(d.hot)+' mm'],['冷 / 热净面积',d.cold.toFixed(1)+' / '+d.hot.toFixed(1)+' cm²'],['混合净面积',(d.cold+d.hot).toFixed(1)+' cm²'],['扩压段长度','232 mm']]
 return <div className={'app'+(large?' cinema':'')}>
  <header><div className="brand"><Aperture size={28} strokeWidth={1.65}/></div><h1>氢能燃料电池发动机</h1><span className="mark">4B</span>
   <div className="head-meta"><span className="indicator"/>紧凑五级掺混 <i/> 6 000 m 巡航</div>
   <button className="about" onClick={()=>show(true)}><BookOpen size={16}/>设计参数</button>
  </header>
  <nav aria-label="模型视图">{tabs.map(([id,name,Icon])=><a key={id} href={'#'+id} onClick={()=>{if(id===m){jump(id);showProjection(false)}}} aria-current={m===id?'page':undefined}><Icon size={19}/>{name}</a>)}</nav>
  <main>
   <section className="stage" aria-label={title}>
    {projected?<Projection/>:diagram?<Flow state={s}/>:<Viewer s={s}/>}
    <div className="hud"><div className="caption"><span className="indicator"/>{title}</div>
     <button className="expand" title={large?'还原窗口':'放大视图'} aria-label={large?'还原窗口':'放大视图'} onClick={()=>expand(!large)}>{large?<Minimize size={18}/>:<Maximize size={18}/>}</button>
    </div>
    <div className="bottom">
    {diagram?<div className="player"><button aria-label={s.playing?'暂停演示':'继续演示'} onClick={()=>patch({playing:!s.playing})}>{s.playing?<Pause size={16}/>:<Play size={16}/>}</button>{phases.map((n,j)=><button key={n} aria-pressed={j===s.step} onClick={()=>patch({step:j})}>{n}</button>)}</div>:
    <div className="player">{(['iso','side','end'] as const).map((id,j)=><button key={id} aria-pressed={!projected&&pose===id} onClick={()=>{project(false);patch({pose:id,reset:s.reset+1})}}>{['轴测','侧视','端视'][j]}</button>)}{home&&<button aria-pressed={projected} onClick={()=>project(!projected)}>迎风投影</button>}<b/><button title="复位视角" aria-label="复位视角" onClick={()=>{project(false);patch({reset:s.reset+1})}}><RotateCcw size={16}/></button></div>}
     {projected?null:diagram||canFlow&&s.arrows?<Legend omit={rec||ej}/>:<div className="hint"><Move3d size={15}/>拖动旋转 · 滚轮缩放 · 右键平移</div>}
    </div>
   </section>
   <aside>
    <div className="aside-head"><SlidersHorizontal size={19}/><h2>{flow?'演示设置':'观察设置'}</h2></div>
    {flow&&<>
     <Block title="展示方式"><Seq aria="展示方式" values={['气路原理图','三维剖面']} chosen={flat?0:1} on={j=>{setFlat(j===0);patch({pose:'side',half:true,arrows:true})}}/></Block>
     <Block title="气流路径"><div className="phases">{phases.map((n,j)=><button key={n} aria-pressed={j===s.step} onClick={()=>patch({step:j})}><span>0{j+1}</span>{n}</button>)}</div><p>{descriptions[s.step]}</p></Block>
    </>}
    {(ej||stack)&&<Block title={ej?'级间位置':'电堆级次'}><Seq aria="级次" values={ej?['1 → 2','2 → 3','3 → 4','4 → 5']:labels} chosen={ej?i-1:i} on={n=>patch({idx:ej?n+1:n})}/></Block>}
    {(rec||ej||stack)&&<Block title="观察对象"><div className={stack?'':'lens'}><Seq aria="观察对象" values={lenses.map(l=>stack&&l==='assembly'?'并联短堆':opt[l]!)} chosen={lenses.indexOf(lens)} on={j=>inspect(lenses[j])}/></div></Block>}
    {cut&&!flow&&<Block title="剖切方式"><Seq aria="剖切方式" values={['轴向半剖','完整外观']} chosen={half?0:1} on={j=>patch({half:j===0,arrows:j===0&&s.arrows})}/></Block>}
    {!projected&&(flow||home||i===4)&&<Block title="第五级出口温度目标"><Seq aria="五级出口气温" values={['50 ℃ 调温','60 ℃ 等量']} chosen={cool?0:1} on={j=>patch({cool:j===0})}/></Block>}
    {(canFlow||home&&!projected)&&<div className="block motion">
     {!flow&&<label><input type="checkbox" checked={s.arrows} onChange={()=>patch({arrows:!s.arrows,half:true})}/>显示气流</label>}
     {(s.arrows||flow)&&<div className="flex"><button className="play" onClick={()=>patch({playing:!s.playing})}>{s.playing?<Pause size={14}/>:<Play size={14}/>}{s.playing?'暂停':'播放'}</button><Seq aria="播放速度" values={['0.5×','1×','2×']} chosen={[.5,1,2].indexOf(s.speed)} on={j=>patch({speed:[.5,1,2][j]})}/></div>}
    </div>}
    {!flow&&<Block title={home?'整机布置':stack?'几何尺寸':'引射器尺寸'}><Facts rows={facts}/></Block>}
    {(ej||rec||flow)&&<Block title={flow?'第五级目标分配':g.name+'掺混目标'}><Facts rows={flow?
     [['新风 / 热气',cool?'1.236 / 0.702 kg/s':'0.969 / 0.969 kg/s'],['五级进气',cool?'13.7 ℃':'23.7 ℃'],['冷却气总排量',v.total+' kg/s']]:
     [['新风 / 热气',v.cold+' / '+v.hot+' kg/s'],['引射比',v.ratio],['进堆温度',v.tin+' ℃']]}/></Block>}
    {projected&&<Block title="轴向布置"><Facts rows={[['单级堆段',span+' mm'],['级距',pitch+' mm'],['总轴向长度',((tail+218)/1000).toFixed(2)+' m']]}/><p>前端保留风扇短涵道。后段最大外径位于第四级紧固件，约 582 mm。投影按 600 mm 控制外径绘制。</p></Block>}
    {home&&!projected&&<details className="block" open><summary>部件显隐<ChevronDown size={16}/></summary><div className="checks">{(Object.keys(layerNames) as (keyof typeof layers)[]).map(k=><label key={k}><input type="checkbox" checked={layers[k]} onChange={()=>patch({layers:{...layers,[k]:!layers[k]}})}/>{layerNames[k]}</label>)}</div></details>}
   </aside>
  </main>
  {about&&<div className="shade" onClick={()=>show(false)}><article role="dialog" aria-modal="true" aria-label="设计参数" onClick={e=>e.stopPropagation()}><button aria-label="关闭" className="close" onClick={()=>show(false)}><X size={20}/></button>
   <h2>4B · 紧凑五级掺混</h2>
   <p>风扇叶尖直径 1200 mm，后段含紧固件最大直径约 582 mm。以 600 mm 控制后段最大外径，外围单边留出 300 mm，外环投影面积占风扇圆盘的 75%。该比例只描述几何空间。</p>
   <table><thead><tr>{['电堆','内 / 外径 mm','冷缝 mm','热道 mm','并联段'].map(n=><th key={n}>{n}</th>)}</tr></thead><tbody>{stages.map((q,j)=>{const a=mixerDims(j,cool);return <tr key={q.name}><td>{q.name}</td><td>{q.ri*2} / {q.ro*2}</td><td>{(a.cold*100/(Math.PI*2*a.R)).toFixed(2)}</td><td>{(a.hot*100/(Math.PI*2*a.R)).toFixed(2)}</td><td>4 对</td></tr>})}</tbody></table>
   <h3>电堆与流道</h3><p>每级 8 段并联，每段 408 片，单片有效区 120 × 38 mm。每片 96 个 1 × 1 mm 轴向孔，孔长 48 mm。单级堆段 {span} mm，级距 {pitch} mm，整机轴向约 {((tail+218)/1000).toFixed(2)} m。</p>
   <h3>掺混与排气</h3><p>每圈 48 个波瓣，收敛段 100 mm，混合段 90 mm，扩压段 232 mm。表中冷缝和热道按净面积折算。一级前两对短堆自回流，后两对送入二级。二至五级从内侧布气，多余热气由各级外周向后排出。</p>
   <h3>设计工况</h3><p>电功率目标 400 kW。演示沿用 6000 m 巡航的流量和温度目标，箭头仅表示流向。缩径后，整级压降、引射能力和可用推力尚未重新验证。</p>
  </article></div>}
 </div>
}
createRoot(document.getElementById('root')!).render(<App/>)

