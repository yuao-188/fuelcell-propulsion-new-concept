import {useEffect,useState,ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import {Aperture,Box,RefreshCw,Wind,Layers,PanelTop,ArrowUpRight,Waypoints,RotateCcw,SlidersHorizontal,Maximize,Minimize,Pause,Play,Move3d,ChevronDown,BookOpen} from 'lucide-react'
import Viewer from './Viewer'
import Flow from './Flow'
import Projection from './Projection'
import {Mode,Lens,State,labels,stages,defaults,palette,layerNames,phases,descriptions,openArea,short,long,net,gross} from './design'
import {mixerDims} from './mixer'
import {point,channels} from './balance'
import {Compare,fmt} from './Review'
import './styles.css'

const tabs=[
 ['overview','整机总览',Box],['stack','五级交错电堆',Layers],['return','一级双回流',RefreshCw],['ejector','波瓣引射器',Waypoints],['cell','单电池与流道',PanelTop],['flow','气流演示',Wind]
] as const
const address=()=>tabs.find(t=>t[0]===location.hash.slice(1))?.[0]||'overview'
function init(mode:Mode):State{
 const side=mode==='return'||mode==='flow'
 return {mode,lens:mode==='ejector'?'sector':mode==='cell'?'plate':'assembly',pose:side?'side':'iso',idx:mode==='ejector'?1:0,half:!['overview','stack'].includes(mode),cool:true,traces:mode==='flow',layers:defaults,reset:0,playing:true,speed:1,step:0}
}
function Seq({values,chosen,on,aria}:{values:string[];chosen:number;on:(i:number)=>void;aria:string}){
 return <div className="seq" role="group" aria-label={aria}>{values.map((v,i)=><button key={v} aria-pressed={i===chosen} onClick={()=>on(i)}>{v}</button>)}</div>
}
function Block({title,children}:{title:string,children:ReactNode}){return <section className="block"><h3>{title}</h3>{children}</section>}
function Facts({rows}:{rows:string[][]}){return <dl>{rows.map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>}

function Legend({brief=false}:{brief?:boolean}){return <div className="legend">{Object.values(palette).map((v,i)=>brief&&i>2?null:<span key={i}><i style={{background:v}}/>{['新风','热气','掺混气','汇流','推进','长回流'][i]}</span>)}</div>}
const opt:Record<Lens,string>={assembly:'安装位置',sector:'轴向剖面',lobes:'波瓣尾缘',ring:'整环',plate:'单片剖面',holes:'方孔近景',bare:'仅看电堆',near:'前端回弯',aft:'尾端取气'}
function App(){
 const [s,set]=useState(()=>init(address())),[flat,setFlat]=useState(true),[large,expand]=useState(false),[about,show]=useState(-1)
 const [proj,project]=useState(location.hash==='#projection')
 const {mode:m,lens,idx:i,pose,half,layers}=s
 useEffect(()=>{const n=document.querySelector('nav a[aria-current]') as HTMLElement|null;if(n&&n.parentElement){const a=n.parentElement;a.scrollLeft=n.offsetLeft-a.offsetLeft-(a.clientWidth-n.offsetWidth)*.5}},[m])
 const home=m==='overview',flow=m==='flow',rec=m==='return',stack=m==='stack',cell=m==='cell',ej=m==='ejector',diagram=flow&&flat,projected=home&&proj
 const patch=(v:Partial<State>)=>set(old=>({...old,...v}))
 function jump(next:Mode){set(prev=>({...init(next),speed:prev.speed}));setFlat(true);expand(false);project(location.hash==='#projection');document.querySelector('aside')?.scrollTo(0,0)}
 function showProjection(b:boolean){project(b);if(home)history.replaceState(null,'',b?'#projection':'#overview')}
 useEffect(()=>{
  function hash(){jump(address())}
  function escape(e:KeyboardEvent){if(e.key==='Escape'){show(-1);expand(false)}}
  window.addEventListener('hashchange',hash);window.addEventListener('keydown',escape)
  return ()=>{window.removeEventListener('hashchange',hash);window.removeEventListener('keydown',escape)}
 },[])
 const g=stages[i],d=mixerDims(i)
 const lenses:Lens[]=stack?['assembly','bare']:rec?['assembly','near','aft']:cell?['plate','holes']:['assembly','sector','lobes','ring']
 const cut=!projected&&!flow&&!rec&&!cell&&!['sector','lobes'].includes(lens)
 const canFlow=(home&&!projected)||rec||flow||ej&&['sector','assembly'].includes(lens)
 const title=projected?'迎风投影 · 尺寸对比':home?'五级锥环 · 双回流 4B':flow?(flat?'推进与冷却气路 · 设计点':'三维气流剖面'):stack?(lens==='bare'?'五级独立锥环':'五级交错进气总成'):cell?g.name+' · '+opt[lens]:rec?({assembly:'一级双回流',near:'一级吸气腔与止回阀',aft:'尾端汇流与取气'}[lens as 'assembly']):g.name+'引射器 · '+opt[lens]
 function inspect(l:Lens){
  patch({lens:l,pose:rec||l==='assembly'&&ej?'side':'iso',half:rec||ej&&l!=='ring',step:0,traces:s.traces&&(rec||ej&&l!=='ring')})
 }
 const facts=home?[['风扇直径','Φ1200 mm'],['后段控制外径','Φ560 mm'],['外环投影面积',openArea.toFixed(3)+' m² · 78.2%'],['整机长度','2150 mm'],['堆端初选功率',gross.toFixed(2)+' kW']]:
 stack?[['完整锥环','5 级 · 1676 片'],['每级轴长','80 mm'],['轴向级距','240 mm'],['级间净距','160 mm'],['进气唇口起点','前级堆长的 54%']]:
 cell?[['周向单电池',g.n+' 片'],['单片有效区','110 × 70 mm'],['内侧 / 外侧','38 排单孔 / 46 排双孔'],['单孔净截面','1 × 1 mm'],['斜孔长 / 节距','80.9 / 1.25 mm'],['单片冷却孔','130 个'],['设计孔速',channels(i).v.toFixed(2)+' m/s'],['孔道及进出口损失',Math.round(channels(i).loss)+' Pa']]:
 ej?[['波瓣数量','24 瓣'],['径向峰谷差','16 mm'],['单瓣冷侧',(d.cold*100/24).toFixed(2)+' mm²'],['单瓣热侧',(d.hot*100/24).toFixed(2)+' mm²'],['收敛 / 混合','40 / 40 mm'],['扩压 / 布气','50 / 30 mm']]:
 [['新风',fmt(stages[0].fresh)+' kg/s'],['一级短回流',fmt(short)+' kg/s'],['尾端长回流',fmt(long)+' kg/s'],['全机净排气',fmt(net)+' kg/s']]
 return <div className={'app'+(large?' cinema':'')}>
  <header><div className="brand"><Aperture size={28} strokeWidth={1.65}/></div><h1>氢能燃料电池发动机</h1><span className="mark">4B</span>
   <div className="head-meta"><span className="indicator"/>五级交错双回流 <i/> 6 000 m 巡航</div>
   <button title="设计与校核" aria-label="设计与校核" className="about" onClick={()=>show(0)}><BookOpen size={16}/>设计与校核</button>
  </header>
  <nav aria-label="模型视图">{tabs.map(([id,name,Icon])=><a key={id} href={'#'+id} onClick={()=>{if(id===m)jump(id)}} aria-current={m===id?'page':undefined}><Icon size={19}/>{name}</a>)}</nav>
  <main>
   <section className="stage" aria-label={title}>
    {projected?<Projection/>:diagram?<Flow state={s}/>:<Viewer s={s}/>}
    <div className="hud"><div className="caption"><span className="indicator"/>{title}</div>
     <button className="expand" title={large?'还原窗口':'放大视图'} aria-label={large?'还原窗口':'放大视图'} onClick={()=>expand(!large)}>{large?<Minimize size={18}/>:<Maximize size={18}/>}</button>
    </div>
    <div className="bottom">
    {diagram?<div className="player"><button aria-label={s.playing?'暂停演示':'继续演示'} onClick={()=>patch({playing:!s.playing})}>{s.playing?<Pause size={16}/>:<Play size={16}/>}</button>{phases.map((n,j)=><button key={n} aria-pressed={j===s.step} onClick={()=>patch({step:j})}>{n}</button>)}</div>:
    <div className="player">{(['iso','side','end'] as const).map((id,j)=><button key={id} aria-pressed={!projected&&pose===id} onClick={()=>{if(projected)showProjection(false);patch({pose:id,reset:s.reset+1})}}>{['轴测','侧视','端视'][j]}</button>)}{home&&<button aria-pressed={projected} onClick={()=>showProjection(!projected)}>迎风投影</button>}<b/><button title="复位视角" aria-label="复位视角" onClick={()=>{if(projected)showProjection(false);patch({reset:s.reset+1})}}><RotateCcw size={16}/></button></div>}
     {projected?null:diagram||canFlow&&s.traces?<Legend brief={ej}/>:<div className="hint"><Move3d size={15}/>拖动旋转 · 滚轮缩放 · 右键平移</div>}
    </div>
   </section>
   <aside>
    <div className="aside-head"><SlidersHorizontal size={19}/><h2>{flow?'演示设置':'观察设置'}</h2></div>
    {flow&&<>
     <Block title="展示方式"><Seq aria="展示方式" values={['气路原理图','三维剖面']} chosen={flat?0:1} on={j=>{setFlat(j===0);patch({pose:'side',half:true,traces:true})}}/></Block>
     <Block title="气流路径"><div className="phases">{phases.map((n,j)=><button key={n} aria-pressed={j===s.step} onClick={()=>patch({step:j})}><span>0{j+1}</span>{n}</button>)}</div><p>{descriptions[s.step]}</p></Block>
    </>}
    {(ej||cell)&&<Block title={ej?'引射器位置':'电堆级次'}><Seq aria="级次" values={labels} chosen={i} on={n=>patch({idx:n})}/></Block>}
    {(rec||ej||stack||cell)&&<Block title="观察对象"><div className={ej?'lens':''}><Seq aria="观察对象" values={lenses.map(l=>l==='assembly'&&rec?'全回路':l==='assembly'&&stack?'进气总成':opt[l])} chosen={lenses.indexOf(lens)} on={j=>inspect(lenses[j])}/></div></Block>}
    {cut&&<Block title="剖切方式"><Seq aria="剖切方式" values={['完整外观','轴向半剖']} chosen={half?1:0} on={j=>patch({half:j===1,traces:j===1&&s.traces})}/></Block>}
    {canFlow&&<div className="block motion">
     {!flow&&<label><input type="checkbox" checked={s.traces} onChange={()=>patch({traces:!s.traces,half:true})}/>显示气路</label>}
     {(s.traces||flow)&&<div className="flex"><button className="play" onClick={()=>patch({playing:!s.playing})}>{s.playing?<Pause size={14}/>:<Play size={14}/>}{s.playing?'暂停':'播放'}</button><Seq aria="播放速度" values={['0.5×','1×','2×']} chosen={[.5,1,2].indexOf(s.speed)} on={j=>patch({speed:[.5,1,2][j]})}/></div>}
    </div>}
    {rec&&<Block title="回流路径演示"><Seq aria="回流路径" values={['两路','短回流','长回流']} chosen={[0,1,4].indexOf(s.step)} on={j=>patch({step:[0,1,4][j],lens:(['assembly','near','assembly'] as Lens[])[j],traces:true,pose:'side',reset:s.reset+1})}/></Block>}
    <Block title={home?'整机布置':stack?'交错排布':ej?'引射器尺寸':cell?'单片与孔道':'气量设计值'}><Facts rows={facts}/></Block>
    {(rec||flow||home)&&<section className="block check"><h3>巡航压差校核</h3><Facts rows={[[ '一级短回流占比',(100*point.sf).toFixed(1)+'%'],['尾端长回流占比',(100*point.lf).toFixed(1)+'%']]}/><button onClick={()=>show(1)}>比较设计与估算 <ArrowUpRight size={15}/></button></section>}
    {stack&&<Block title="各级前端直径 · mm"><Facts rows={stages.map(s=>[s.name+'　内径 / 外径',2*s.ri+' / '+2*s.ro])}/></Block>}
    {ej&&<Block title="冷、热气设计流量"><Facts rows={[[ '冷气',fmt(g.fresh)+' kg/s'],['热气',fmt(g.hot)+' kg/s']]}/></Block>}
    {(home&&!projected||stack&&lens!=='bare')&&<details className="block" open><summary>部件显隐<ChevronDown size={16}/></summary><div className="checks">{(Object.keys(layerNames) as (keyof typeof layers)[]).filter(k=>home||!['nacelle','compressorCase'].includes(k)).map(k=><label key={k}><input type="checkbox" checked={layers[k]} onChange={()=>patch({layers:{...layers,[k]:!layers[k]}})}/>{layerNames[k]}</label>)}</div></details>}
   </aside>
  </main>
  {about>=0&&<Compare initial={about} close={()=>show(-1)}/>}
 </div>
}
createRoot(document.getElementById('root')!).render(<App/>)
