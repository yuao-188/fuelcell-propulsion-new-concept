import {useEffect,useState,useMemo,ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import {Aperture,Box,RefreshCw,Wind,Layers,Cylinder,Waypoints,RotateCcw,SlidersHorizontal,Maximize,Minimize,Pause,Play,Move3d,ChevronDown,BookOpen,Network,Focus} from 'lucide-react'
import Viewer from './Viewer'
import Flow from './Flow'
import Circuit from './Circuit'
import {lineColors,lineNames} from './circuit3d'
import Projection from './Projection'
import {Mode,Lens,State,installedX,end,labels,stages,PackLayers,packLayers,visiblePack,defaults,palette,layerNames,phases,descriptions,openArea,short,long,net,gross} from './design'
import {mixerDims} from './mixer'
import {operatingPoint} from './balance'
import {Compare,fmt} from './Review'
import './styles.css'

const tabs=[
 ['overview','整机总览',Box],['pair','一级与二级电堆',Layers],['single','单级电堆与气路',Cylinder],['return','一级双回流',RefreshCw],['ejector','波瓣引射器',Waypoints],['gas','反应气管路',Network],['pickup','回流取气口',Focus],['flow','气流演示',Wind]
] as const
const address=()=>{
 const id=location.hash.slice(1)
 if(id==='stack')return 'pair'
 if(id==='cell')return 'single'
 return tabs.find(t=>t[0]===id)?.[0]||'overview'
}
function init(mode:Mode):State{
 const side=mode==='return'||mode==='flow'||mode==='pickup'
 return {mode,packs:[visiblePack,visiblePack],transparent:false,radius:74,offset:0,services:lineNames.map(()=>true),lens:mode==='ejector'?'sector':'assembly',pose:side?'side':'iso',idx:mode==='ejector'?1:0,half:mode!=='overview',cool:true,traces:mode==='flow',layers:mode==='gas'?{...defaults,cells:false}:mode==='pickup'?{...defaults,casing:false,lines:false}:defaults,reset:0,playing:true,speed:1,step:0}
}
function Seq({values,chosen,on,aria}:{values:string[];chosen:number;on:(i:number)=>void;aria:string}){
 return <div className="seq" role="group" aria-label={aria}>{values.map((v,i)=><button key={v} aria-pressed={i===chosen} onClick={()=>on(i)}>{v}</button>)}</div>
}
function Block({title,children}:{title:string,children:ReactNode}){return <section className="block"><h3>{title}</h3>{children}</section>}
function Facts({rows}:{rows:string[][]}){return <dl>{rows.map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>}

function Legend({brief=false}:{brief?:boolean}){return <div className="legend">{Object.values(palette).map((v,i)=>brief&&i>2?null:<span key={i}><i style={{background:v}}/>{['新风','热气','掺混气','汇流','推进','长回流'][i]}</span>)}</div>}
const opt:Record<Lens,string>={heat:'液氢预热',connections:'单级接口',separator:'分水回氢',diagram:'系统原理图',assembly:'安装位置',sector:'轴向剖面',lobes:'波瓣尾缘',ring:'整环',near:'前端回弯',aft:'尾端取气'}
function PackControls({s,patch}:{s:State,patch:(v:Partial<State>)=>void}){
 const pair=s.mode==='pair'
 const keys=Object.keys(packLayers) as (keyof PackLayers)[]
 const toggle=(i:number,k:keyof PackLayers)=>patch({packs:s.packs.map((p,j)=>j===i?{...p,[k]:!p[k]}:p)})
 const restore=()=>patch({packs:[visiblePack,visiblePack],layers:defaults,transparent:false,services:lineNames.map(()=>true)})
 return <section className="block pack-controls">
   <div className="service-title"><h3>部件显隐</h3><button onClick={restore}>全部显示</button></div>
   {pair?<div className="pack-table">
     <div className="pack-columns"><span/>{labels.slice(0,2).map(name=><span key={name}>{name}</span>)}</div>
     {keys.map(k=><div key={k}>
       <span>{packLayers[k]}</span>
       {s.packs.map((p,j)=><label key={j}><input type="checkbox" aria-label={labels[j]+packLayers[k]} checked={p[k]} onChange={()=>toggle(j,k)}/></label>)}
     </div>)}
     <label className="pack-return"><input type="checkbox" checked={s.layers.pipes} onChange={()=>patch({layers:{...s.layers,pipes:!s.layers.pipes}})}/>回流环道与止回阀</label>
   </div>:<div className="pack-shell">
     <label><input type="checkbox" checked={s.layers.cells} onChange={()=>patch({layers:{...s.layers,cells:!s.layers.cells}})}/>锥环电堆</label>
     <button aria-pressed={s.transparent&&s.layers.cells} onClick={()=>patch({transparent:!s.layers.cells||!s.transparent,layers:{...s.layers,cells:true}})}>半透明</button>
   </div>}
   <div className="services pack-gases">
     <h3>反应气管路</h3>
     {[0,3,2,1].map(j=><div key={j} style={{'--line':lineColors[j]} as React.CSSProperties}>
       <label><input type="checkbox" checked={s.services[j]} onChange={()=>patch({services:s.services.map((v,k)=>j===k?!v:v)})}/><i/>{lineNames[j]}</label>
       <button aria-label={'单看'+lineNames[j]} onClick={()=>patch({services:s.services.map((_,k)=>k===j)})}>单看</button>
     </div>)}
   </div>
 </section>
}
function App(){
 const [s,set]=useState(()=>init(address())),[flat,setFlat]=useState(true),[large,expand]=useState(false),[about,show]=useState(-1)
 const [proj,project]=useState(location.hash==='#projection')
 const {mode:m,lens,idx:i,pose,half,layers}=s
 useEffect(()=>{const n=document.querySelector('nav a[aria-current]') as HTMLElement|null;if(n&&n.parentElement){const a=n.parentElement;a.scrollLeft=n.offsetLeft-a.offsetLeft-(a.clientWidth-n.offsetWidth)*.5}},[m])
 const gas=m==='gas',noz=m==='pickup',schematic=gas&&lens==='diagram'
 const point=useMemo(()=>operatingPoint(100,25000,0,s.radius),[s.radius])
 const home=m==='overview',flow=m==='flow',rec=m==='return',pair=m==='pair',single=m==='single',ej=m==='ejector',diagram=flow&&flat,projected=home&&proj
 const patch=(v:Partial<State>)=>set(old=>({...old,...v}))
 function jump(next:Mode){set(prev=>({...init(next),speed:prev.speed,radius:prev.radius,offset:prev.offset}));setFlat(true);expand(false);project(location.hash==='#projection');document.querySelector('aside')?.scrollTo(0,0)}
 function showProjection(b:boolean){project(b);if(home)history.replaceState(null,'',b?'#projection':'#overview')}
 useEffect(()=>{
  function hash(){jump(address())}
  function escape(e:KeyboardEvent){if(e.key==='Escape'){show(-1);expand(false)}}
  window.addEventListener('hashchange',hash);window.addEventListener('keydown',escape)
  return ()=>{window.removeEventListener('hashchange',hash);window.removeEventListener('keydown',escape)}
 },[])
 const g=stages[i],d=mixerDims(i)
 const lenses:Lens[]=rec?['assembly','near','aft']:['assembly','sector','lobes','ring']
 const cut=!gas&&!projected&&!flow&&!rec&&!['sector','lobes'].includes(lens)
 const canFlow=(home&&!projected)||rec||flow||ej&&['sector','assembly'].includes(lens)
 const title=noz?'长回流入口 · 分瓣取气唇':gas?(lens==='assembly'?'五级并联总管':lens==='connections'?g.name+' · 四角集管':opt[lens]):projected?'迎风投影 · 尺寸对比':home?'五级锥环 · 双回流 4B':flow?(flat?'推进与冷却气路 · 设计点':'三维气流剖面'):pair?'一级与二级电堆':single?g.name+'电堆 · 反应气路':rec?({assembly:'一级双回流',near:'一级吸气腔与止回阀',aft:'尾端汇流与取气'}[lens as 'assembly']):g.name+'引射器 · '+opt[lens]
 function inspect(l:Lens){
  patch({lens:l,pose:rec||l==='assembly'&&ej?'side':'iso',half:rec||ej&&l!=='ring',step:0,traces:s.traces&&(rec||ej&&l!=='ring')})
 }
 const facts=noz?[['上侧开口高度',s.radius+s.offset-59+' mm'],['下侧开口高度',s.radius-s.offset-59+' mm'],['入口环形面积',(Math.PI*(s.radius**2-59**2)/100).toFixed(1)+' cm²'],['长回流估算',fmt(point.lr)+' kg/s']]:home?[['风扇直径','Φ1200 mm'],['后段控制外径','Φ560 mm'],['外环投影面积',openArea.toFixed(3)+' m² · 78.2%'],['整机长度',installedX(end)+' mm'],['堆端初选功率',gross.toFixed(2)+' kW']]:
 ej?[['波瓣数量','24 瓣'],['径向峰谷差','16 mm'],['单瓣冷侧',(d.cold*100/24).toFixed(2)+' mm²'],['单瓣热侧',(d.hot*100/24).toFixed(2)+' mm²'],['收敛 / 混合','40 / 40 mm'],['扩压 / 布气','50 / 30 mm']]:
 [['新风',fmt(stages[0].fresh)+' kg/s'],['一级短回流',fmt(short)+' kg/s'],['尾端长回流',fmt(long)+' kg/s'],['全机净排气',fmt(net)+' kg/s']]
 return <div className={'app'+(large?' cinema':'')}>
  <header><div className="brand"><Aperture size={28} strokeWidth={1.65}/></div><h1>氢能燃料电池发动机</h1><span className="mark">4B</span>
   <div className="head-meta"><span className="indicator"/>五级交错双回流</div>
   <button title="设计与校核" aria-label="设计与校核" className="about" onClick={()=>show(0)}><BookOpen size={16}/>设计与校核</button>
  </header>
  <nav aria-label="模型视图">{tabs.map(([id,name,Icon])=><a key={id} href={'#'+id} onClick={()=>{if(id===m)jump(id)}} aria-current={m===id?'page':undefined}><Icon size={19}/>{name}</a>)}</nav>
  <main>
   <section className="stage" aria-label={title}>
    {schematic?<Circuit/>:projected?<Projection/>:diagram?<Flow state={s}/>:<Viewer s={s}/>}
    <div className="hud"><div className="caption"><span className="indicator"/>{title}</div>
     <button className="expand" title={large?'还原窗口':'放大视图'} aria-label={large?'还原窗口':'放大视图'} onClick={()=>expand(!large)}>{large?<Minimize size={18}/>:<Maximize size={18}/>}</button>
    </div>
    {!schematic&&<div className="bottom">
    {diagram?<div className="player"><button aria-label={s.playing?'暂停演示':'继续演示'} onClick={()=>patch({playing:!s.playing})}>{s.playing?<Pause size={16}/>:<Play size={16}/>}</button>{phases.map((n,j)=><button key={n} aria-pressed={j===s.step} onClick={()=>patch({step:j})}>{n}</button>)}</div>:
    <div className="player">{(['iso','side','end'] as const).map((id,j)=><button key={id} aria-pressed={!projected&&pose===id} onClick={()=>{if(projected)showProjection(false);patch({pose:id,reset:s.reset+1})}}>{['轴测','侧视','端视'][j]}</button>)}{home&&<button aria-pressed={projected} onClick={()=>showProjection(!projected)}>迎风投影</button>}<b/><button title="复位视角" aria-label="复位视角" onClick={()=>{if(projected)showProjection(false);patch({reset:s.reset+1})}}><RotateCcw size={16}/></button></div>}
     {projected?null:diagram||canFlow&&s.traces?<Legend brief={ej}/>:<div className="hint"><Move3d size={15}/>拖动旋转 · 滚轮缩放 · 右键平移</div>}
    </div>}
   </section>
   <aside>
    <div className="aside-head"><SlidersHorizontal size={19}/><h2>{flow?'演示设置':'观察设置'}</h2></div>
    {(noz||rec&&lens==='aft')&&<>
      <section className="block lip-control">
        <label htmlFor="diameter">取气唇内径<b>{s.radius*2} mm</b></label>
        <input type="range" id="diameter" min={130} max={190} step={2} value={s.radius*2} onChange={e=>patch({radius:+e.target.value/2})}/>
        <Seq aria="取气唇开度" values={['收缩','基准','扩张']} chosen={[65,74,95].indexOf(s.radius)} on={k=>patch({radius:[65,74,95][k]})}/>
      </section>
      <section className="block lip-control">
        <label htmlFor="pitch">上下差动<b>{s.offset>0?'+':''}{s.offset} mm</b></label>
        <input type="range" id="pitch" min={-3} max={3} step={1} value={s.offset} onChange={e=>patch({offset:+e.target.value,pose:'side'})}/>
        <Seq aria="取气口差动" values={['下侧大','对称','上侧大']} chosen={[-3,0,3].indexOf(s.offset)} on={k=>patch({offset:[-3,0,3][k],pose:'side'})}/>
      </section>
    </>}
    {noz&&<section className="block"><label><input type="checkbox" checked={layers.casing} onChange={()=>patch({layers:{...layers,casing:!layers.casing,lines:!layers.casing},half:true,pose:'side'})}/>显示安装位置</label><label className="ref-stack"><input type="checkbox" checked={layers.lines} onChange={()=>patch({layers:{...layers,lines:!layers.lines}})}/>叠加盘管与分支</label></section>}
    {gas&&<Block title="管路视图"><div className="gas-tabs">{(['assembly','connections','heat','separator','diagram'] as Lens[]).map(l=><button key={l} aria-pressed={lens===l} onClick={()=>patch({lens:l,pose:l==='connections'?'side':'iso',services:lineNames.map(()=>true),layers:{...layers,cells:l==='connections'},reset:s.reset+1})}>{l==='assembly'?'五级总管':opt[l]}</button>)}</div></Block>}
    {gas&&!schematic&&<>
      {lens==='connections'&&<>
       <Block title="电堆级次"><Seq aria="电堆级次" values={labels} chosen={i} on={idx=>patch({idx})}/></Block>
       <Block title="接口与集管"><Seq aria="接口与集管" values={['四角剖面','环形集管']} chosen={layers.cells?0:1} on={k=>patch({layers:{...layers,cells:!k},pose:k?'iso':'side',reset:s.reset+1})}/></Block>
      </>}
      <section className="block">
        <div className="service-title"><h3>管路显隐</h3><button onClick={()=>patch({services:lineNames.map(()=>true)})}>全部显示</button></div>
        <div className="services">{(lens==='connections'?[0,3,2,1]:[0,3,4,2,1,5]).map(j=><div key={j} style={{'--line':lineColors[j]} as React.CSSProperties}><label><input type="checkbox" checked={s.services[j]} onChange={()=>patch({services:s.services.map((v,k)=>j===k?!v:v)})}/><i/>{lineNames[j]}</label><button onClick={()=>patch({services:s.services.map((_,k)=>k===j)})}>单看</button></div>)}</div>
        <label className="ref-stack"><input type="checkbox" checked={layers.cells} onChange={()=>patch({layers:{...layers,cells:!layers.cells},pose:lens==='connections'&&!layers.cells?'side':'iso'})}/>叠加电堆半剖</label>
      </section>
    </>}
    {gas&&<Block title={lens==='heat'?'隔壁气化预热':lens==='connections'?'对角进排气':lens==='separator'?'分水与回氢':'反应气系统'}>
      <p>{lens==='heat'?'液氢从固定段上方接入。四圈螺旋管位于末级之后，管外的冷却尾气向管内氢传热。气氢经调压和引射后送入供氢总管。':lens==='connections'?'沿轴向看上半剖，氢气从右上进入阳极，尾气从左下汇出。空气从左上进入阴极，湿排气从右下汇出。切到环形集管可看见两条供气支路沿密封隔条接入外缘，两条排气支路从内缘接回总管。':lens==='separator'?'上方的阳极分离器将回氢送至引射器，另接独立吹扫口。下方的阴极分离器经背压阀向后排气，两侧分别排水。':'单级压气机向五级阴极并联供气。供氢、回氢、阴极排气各用独立总管，与电堆冷却气路隔开。'}</p>
      {lens==='heat'&&<p>盘管用于展示布置。出口干度、预热温度和防结霜措施待热设计确定。</p>}
    </Block>}
    {flow&&<>
     <Block title="展示方式"><Seq aria="展示方式" values={['气路原理图','三维剖面']} chosen={flat?0:1} on={j=>{setFlat(j===0);patch({pose:'side',half:true,traces:true})}}/></Block>
     <Block title="气流路径"><div className="phases">{phases.map((n,j)=><button key={n} aria-pressed={j===s.step} onClick={()=>patch({step:j})}><span>0{j+1}</span>{n}</button>)}</div><p>{descriptions[s.step]}</p></Block>
    </>}
    {(ej||single)&&<Block title={ej?'引射器位置':'电堆级次'}><Seq aria="级次" values={labels} chosen={i} on={n=>patch({idx:n})}/></Block>}
    {(rec||ej)&&<Block title="观察对象"><div className={ej?'lens':''}><Seq aria="观察对象" values={lenses.map(l=>l==='assembly'&&rec?'全回路':opt[l])} chosen={lenses.indexOf(lens)} on={j=>inspect(lenses[j])}/></div></Block>}
    {cut&&<Block title="剖切方式"><Seq aria="剖切方式" values={['完整外观','轴向半剖']} chosen={half?1:0} on={j=>patch({half:j===1,traces:j===1&&s.traces})}/></Block>}
    {(pair||single)&&<PackControls s={s} patch={patch}/>}
    {canFlow&&<div className="block motion">
     {!flow&&<label><input type="checkbox" checked={s.traces} onChange={()=>patch({traces:!s.traces,half:true})}/>显示气路</label>}
     {(s.traces||flow)&&<div className="flex"><button className="play" onClick={()=>patch({playing:!s.playing})}>{s.playing?<Pause size={14}/>:<Play size={14}/>}{s.playing?'暂停':'播放'}</button><Seq aria="播放速度" values={['0.5×','1×','2×']} chosen={[.5,1,2].indexOf(s.speed)} on={j=>patch({speed:[.5,1,2][j]})}/></div>}
    </div>}
    {rec&&<Block title="回流路径演示"><Seq aria="回流路径" values={['两路','短回流','长回流']} chosen={[0,1,4].indexOf(s.step)} on={j=>patch({step:[0,1,4][j],lens:(['assembly','near','assembly'] as Lens[])[j],traces:true,pose:'side',reset:s.reset+1})}/></Block>}
    {!gas&&!pair&&!single&&<Block title={noz?'取气口几何与估算':home?'整机布置':ej?'引射器尺寸':'气量设计值'}><Facts rows={facts}/>{noz&&<p>金色回弯前的 16 片取气唇绕后端铰轴同步收扩。上下差动只改变周向开口分布。外排气口固定。</p>}</Block>}
    {ej&&<Block title="冷、热气设计流量"><Facts rows={[[ '冷气',fmt(g.fresh)+' kg/s'],['热气',fmt(g.hot)+' kg/s']]}/></Block>}
    {home&&!projected&&<details className="block" open><summary>部件显隐<ChevronDown size={16}/></summary><div className="checks">{(Object.keys(layerNames) as (keyof typeof layers)[]).map(k=><label key={k}><input type="checkbox" checked={layers[k]} onChange={()=>patch({layers:{...layers,[k]:!layers[k]}})}/>{layerNames[k]}</label>)}</div></details>}
   </aside>
  </main>
  {about>=0&&<Compare radius={s.radius} initial={about} close={()=>show(-1)}/>}
 </div>
}
createRoot(document.getElementById('root')!).render(<App/>)
