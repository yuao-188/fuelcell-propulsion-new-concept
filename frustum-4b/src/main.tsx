import {useEffect,useState,ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import {Aperture,Box,RefreshCw,Wind,Layers,Waypoints,RotateCcw,SlidersHorizontal,Maximize,Minimize,Pause,Play,Move3d,ChevronDown,BookOpen,X} from 'lucide-react'
import Viewer from './Viewer'
import Flow from './Flow'
import {Mode,Lens,State,labels,stages,operating,defaults,palette,layerNames,phases,descriptions} from './design'
import {mixerDims} from './mixer'
import './styles.css'
const tabs=[
 ['overview','整机总览',Box],['return','一级自回流',RefreshCw],['ejector','级间波瓣引射',Waypoints],['stack','电堆与流道',Layers],['flow','气流演示',Wind]
] as const
const address=()=>{const v=location.hash.slice(1);return tabs.find(t=>v===t[0])?.[0]||'overview'}
const init=(mode:Mode):State=>({mode,lens:mode==='ejector'?'sector':'assembly',pose:mode==='return'||mode==='flow'?'side':'iso',idx:mode==='ejector'?1:0,half:true,cool:true,arrows:mode==='return'||mode==='flow'||mode==='ejector',layers:defaults,reset:0,playing:true,speed:1,step:0})
function Seq({values,chosen,on,aria}:{values:string[];chosen:number;on:(i:number)=>void;aria:string}){
 return <div className="seq" role="group" aria-label={aria}>{values.map((v,i)=><button key={v} aria-pressed={i===chosen} onClick={()=>on(i)}>{v}</button>)}</div>
}
function Block({title,children}:{title:string,children:ReactNode}){return <section className="block"><h3>{title}</h3>{children}</section>}
function Facts({rows}:{rows:string[][]}){return <dl>{rows.map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>}
function Legend({omit=false}:{omit?:boolean}){return <div className="legend">{Object.values(palette).map((v,i)=>i===3&&omit?null:<span key={i}><i style={{background:v}}/>{['新风','热气','掺混气','排气'][i]}</span>)}</div>}
const opt:Partial<Record<Lens,string>>={assembly:'安装位置',sector:'轴向剖面',lobes:'波瓣尾缘',ring:'整环',plate:'单片',holes:'方孔近景'}
function App(){
 const [s,set]=useState(()=>init(address())),[flat,setFlat]=useState(true),[large,expand]=useState(false),[about,show]=useState(false)
 const {mode:m,lens,idx:i,pose,half,layers,cool}=s
 const home=m==='overview',flow=m==='flow',rec=m==='return',stack=m==='stack',ej=m==='ejector',diagram=flow&&flat
 const patch=(v:Partial<State>)=>set(old=>({...old,...v}))
 function jump(next:Mode){set(prev=>({...init(next),cool:prev.cool,speed:prev.speed}));setFlat(true);expand(false)}
 useEffect(()=>{
  function hash(){jump(address())}
  function escape(e:KeyboardEvent){if(e.key==='Escape'){show(false);expand(false)}}
  window.addEventListener('hashchange',hash);window.addEventListener('keydown',escape)
  return ()=>{window.removeEventListener('hashchange',hash);window.removeEventListener('keydown',escape)}
 },[])
 const d=mixerDims(i,cool),v=operating(i,cool),g=stages[i]
 const lenses:Lens[]=stack?['assembly','plate','holes']:['assembly','sector','lobes','ring']
 const cut=lens==='assembly'||lens==='ring'
 const canFlow=(cut&&half||lens==='sector')&&!stack
 const title=home?'五级环形电堆总成':flow?(flat?'冷却气路原理图':'气流与三维剖面'):stack?g.name+({assembly:' · 双短堆',plate:' · 双极板',holes:' · 冷却孔阵列'}[lens as 'assembly']||''):((i?labels[i-1]+' → '+labels[i]:'一级短回流')+' · '+opt[lens])
 const inspect=(l:Lens)=>patch({lens:l,pose:l==='assembly'&&!stack?'side':'iso',half:l!=='ring',arrows:!stack&&l!=='lobes'&&l!=='ring'})
 const pct=(a:number)=> (a*100/(Math.PI*2*d.R)).toFixed(2)
 const facts=home?[['总电功率','5 × 80 kW'],['短堆配置','每级 2 × 40 kW'],['新风总量',v.total+' kg/s'],['内环总排气',v.total+' kg/s']]:
  stack?lens==='assembly'?[['内径 / 外径',g.ri*2+' / '+g.ro*2+' mm'],['单级轴向长度','292 mm'],['两侧集气腔','各 60 mm'],['中间布气腔','80 mm'],['单级估算压降','约 '+(i===4&&cool?580:g.drop)+' Pa']]:
  [['单片径向宽度','240 mm'],['单孔净截面','1 × 1 mm'],['轴向孔长','46 mm'],['孔距 / 肋宽','1.25 / 0.25 mm'],['每片冷却孔','184 个'],['每个短堆','900 片']]:
  [['平均直径',2*d.R+' mm'],['冷气环缝 · 等效',pct(d.cold)+' mm'],['热气通道 · 等效',pct(d.hot)+' mm'],['冷 / 热净面积',d.cold.toFixed(1)+' / '+d.hot.toFixed(1)+' cm²'],['混合净面积',(d.cold+d.hot).toFixed(1)+' cm²'],['扩压段长度','232 mm']]
 return <div className={'app'+(large?' cinema':'')}>
  <header><div className="brand"><Aperture size={28} strokeWidth={1.65}/></div><h1>氢能燃料电池发动机</h1><span className="mark">4B</span>
   <div className="head-meta"><span className="indicator"/>五级掺混 <i/> 6 000 m 巡航</div>
   <button className="about" onClick={()=>show(true)}><BookOpen size={16}/>设计参数</button>
  </header>
  <nav aria-label="模型视图">{tabs.map(([id,name,Icon])=><a key={id} href={'#'+id} onClick={()=>{if(id===m)jump(id)}} aria-current={m===id?'page':undefined}><Icon size={19}/>{name}</a>)}</nav>
  <main>
   <section className="stage" aria-label={title}>
    {diagram?<Flow state={s}/>:<Viewer s={s}/>}
    <div className="hud"><div className="caption"><span className="indicator"/>{title}</div>
     <button className="expand" title={large?'还原窗口':'放大视图'} aria-label={large?'还原窗口':'放大视图'} onClick={()=>expand(!large)}>{large?<Minimize size={18}/>:<Maximize size={18}/>}</button>
    </div>
    <div className="bottom">
    {diagram?<div className="player"><button aria-label={s.playing?'暂停演示':'继续演示'} onClick={()=>patch({playing:!s.playing})}>{s.playing?<Pause size={16}/>:<Play size={16}/>}</button>{phases.map((n,j)=><button key={n} aria-pressed={j===s.step} onClick={()=>patch({step:j})}>{n}</button>)}</div>:
    <div className="player">{(['iso','side','end'] as const).map((id,j)=><button key={id} aria-pressed={pose===id} onClick={()=>patch({pose:id,reset:s.reset+1})}>{['轴测','侧视','端视'][j]}</button>)}<b/><button title="复位视角" aria-label="复位视角" onClick={()=>patch({reset:s.reset+1})}><RotateCcw size={16}/></button></div>}
     {diagram||canFlow&&s.arrows?<Legend omit={rec||ej}/>:<div className="hint"><Move3d size={15}/>拖动旋转 · 滚轮缩放 · 右键平移</div>}
    </div>
   </section>
   <aside>
    <div className="aside-head"><SlidersHorizontal size={19}/><h2>{flow?'演示设置':'观察设置'}</h2></div>
    {flow&&<>
     <Block title="展示方式"><Seq aria="展示方式" values={['气路原理图','三维剖面']} chosen={flat?0:1} on={j=>{setFlat(j===0);patch({pose:'side',half:true,arrows:true})}}/></Block>
     <Block title="气流路径"><div className="phases">{phases.map((n,j)=><button key={n} aria-pressed={j===s.step} onClick={()=>patch({step:j})}><span>0{j+1}</span>{n}</button>)}</div><p>{descriptions[s.step]}</p></Block>
    </>}
    {(ej||stack)&&<Block title={ej?'级间位置':'电堆级次'}><Seq aria="级次" values={ej?['1 → 2','2 → 3','3 → 4','4 → 5']:labels} chosen={ej?i-1:i} on={n=>patch({idx:ej?n+1:n})}/></Block>}
    {(rec||ej||stack)&&<Block title="观察对象"><div className={stack?'':'lens'}><Seq aria="观察对象" values={lenses.map(l=>stack&&l==='assembly'?'双短堆':opt[l]!)} chosen={lenses.indexOf(lens)} on={j=>inspect(lenses[j])}/></div></Block>}
    {cut&&!flow&&<Block title="剖切方式"><Seq aria="剖切方式" values={['轴向半剖','完整外观']} chosen={half?0:1} on={j=>patch({half:j===0})}/></Block>}
    {(flow||home||i===4)&&<Block title="第五级出口气温"><Seq aria="五级出口气温" values={['50 ℃ 调温','60 ℃ 等量']} chosen={cool?0:1} on={j=>patch({cool:j===0})}/></Block>}
    {canFlow&&<div className="block motion">
     {!flow&&<label><input type="checkbox" checked={s.arrows} onChange={()=>patch({arrows:!s.arrows})}/>显示气流</label>}
     {(s.arrows||flow)&&<div className="flex"><button className="play" onClick={()=>patch({playing:!s.playing})}>{s.playing?<Pause size={14}/>:<Play size={14}/>}{s.playing?'暂停':'播放'}</button><Seq aria="播放速度" values={['0.5×','1×','2×']} chosen={[.5,1,2].indexOf(s.speed)} on={j=>patch({speed:[.5,1,2][j]})}/></div>}
    </div>}
    {!flow&&<Block title={home?'巡航设计点':stack?'几何尺寸':'引射器尺寸'}><Facts rows={facts}/></Block>}
    {(ej||rec||flow)&&<Block title={flow?'第五级气流分配':g.name+'掺混工况'}><Facts rows={flow?
     [['新风 / 热气',cool?'1.236 / 0.702 kg/s':'0.969 / 0.969 kg/s'],['五级进气',cool?'13.7 ℃':'23.7 ℃'],['全机排气',v.total+' kg/s']]:
     [['新风 / 热气',v.cold+' / '+v.hot+' kg/s'],['引射比',v.ratio],['进堆温度',v.tin+' ℃'],...(rec?[['回流所需压升','878 Pa']]:[])]}/></Block>}
    {home&&<details className="block" open><summary>部件显隐<ChevronDown size={16}/></summary><div className="checks">{(Object.keys(layerNames) as (keyof typeof layers)[]).map(k=><label key={k}><input type="checkbox" checked={layers[k]} onChange={()=>patch({layers:{...layers,[k]:!layers[k]}})}/>{layerNames[k]}</label>)}</div></details>}
   </aside>
  </main>
  {about&&<div className="shade" onClick={()=>show(false)}><article role="dialog" aria-modal="true" aria-label="设计参数" onClick={e=>e.stopPropagation()}><button aria-label="关闭" className="close" onClick={()=>show(false)}><X size={20}/></button>
   <h2>五级掺混 4B · 设计参数</h2>
   <p>6000 m 巡航，风扇后新风 −12.6 ℃。各级电输出 80 kW，冷却空气各带走 70.72 kW 热量。冷却回路与中心反应气、氢气管路相互独立。</p>
   <table><thead><tr>{['电堆','内 / 外径 mm','冷缝 mm','热道 mm','压降 Pa'].map(n=><th key={n}>{n}</th>)}</tr></thead><tbody>{stages.map((q,j)=>{const a=mixerDims(j,cool);return <tr key={q.name}><td>{q.name}</td><td>{q.ri*2} / {q.ro*2}</td><td>{(a.cold*100/(Math.PI*2*a.R)).toFixed(2)}</td><td>{(a.hot*100/(Math.PI*2*a.R)).toFixed(2)}</td><td>{j===4&&cool?580:q.drop}</td></tr>})}</tbody></table>
   <h3>计算尺寸</h3><p>单级按 60 + 46 + 80 + 46 + 60 mm 排列。单片有效段 230 × 35.97 mm。每个短堆 900 片，每片 184 个 1 mm² 直通孔。整机按节距显示孔阵列，单片和方孔近景使用贯通几何。</p>
   <h3>展示选型</h3><p>波瓣每圈 48 个，收敛段 100 mm，等面积混合段 90 mm，扩压段 232 mm。另留 68 mm 转弯段和 88 mm 级间连接，级距 870 mm。环缝尺寸为净面积等效值。中心管路简化展示。后段外涵参考内径 1360 mm，可在整机总览中开启。</p>
   <p>流量、温度和压降取自一维设计点。彩色箭头表示流向，速度仅用于演示。模型未经过 CFD 或试验验证。</p>
  </article></div>}
 </div>
}
createRoot(document.getElementById('root')!).render(<App/>)

