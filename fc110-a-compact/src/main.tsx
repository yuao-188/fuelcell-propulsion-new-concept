import {useEffect,useState,ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import {Aperture,Box,RefreshCw,Wind,Layers,Cylinder,Waypoints,RotateCcw,SlidersHorizontal,Maximize,Minimize,Pause,Play,Move3d,Network,Fan,ScanLine,Ruler,X} from 'lucide-react'
import Viewer from './Viewer'
import Flow from './Flow'
import Circuit from './Circuit'
import {lineColors,lineNames} from './circuit3d'
import Projection from './Projection'
import {Mode,Lens,State,Pose,Layers as Parts,labels,stages,PackLayers,packLayers,visiblePack,defaults,palette,layerNames,phases,base,end,stackLength,coolingLength,largestStackD,wrap,splitD,compressor,fanD,coneAngle,splitter,noseOffset} from './design'
import './styles.css'

const tabs=[
 ['overview','整机总览',Box],['front','推进与增压',Fan],['pair','一级与二级电堆',Layers],['single','单级电堆与气路',Cylinder],['return','一级自回流',RefreshCw],['ejector','波瓣引射器',Waypoints],['gas','反应气管路',Network],['heat','尾段换热器',ScanLine],['flow','气流演示',Wind]
] as const
function address():Mode{
 const id=location.hash.slice(1)
 if(id==='compressor'||id==='buffer'||id==='motor')return 'front'
 if(id==='splitter'||id==='actuator')return 'return'
 if(id==='interstage')return 'ejector'
 if(id==='channels')return 'single'
 if(id==='frustum'||id==='profile')return 'overview'
 return id==='projection'?'overview':tabs.find(t=>t[0]===id)?.[0]||'overview'
}
const lenses:Partial<Record<Mode,Lens[]>>={
 front:['assembly','fan','join','buffer','wheel'],return:['assembly','near','split','drive'],ejector:['sector','ring','lobes','assembly'],
 gas:['assembly','connections','separator','diagram'],heat:['web','assembly']
}
const opt:Record<Lens,string>={assembly:'安装位置',sector:'轴向剖面',lobes:'波瓣尾缘',ring:'完整环道',near:'前端回弯',split:'堆后分流',drive:'分流机构',wheel:'离心叶轮',join:'电机与进气',buffer:'堆前增压',fan:'风扇静叶',heat:'液氢预热',connections:'四角接口',separator:'分水回氢',diagram:'系统原理图',web:'蛛网管束'}
// Keep the compact stage visible from both sides when inspecting it on its own.
const detailVisibility=(lens:Lens)=>({inlet:lens!=='buffer',pipes:lens!=='buffer',casing:lens!=='buffer'})
function init(mode:Mode):State{
 const sideProfile=mode==='overview'&&['#frustum','#profile'].includes(location.hash)
 const lens=mode==='return'&&location.hash==='#splitter'?'split':mode==='return'&&location.hash==='#actuator'?'drive':mode==='single'&&location.hash==='#channels'?'split':mode==='front'&&['#compressor','#motor'].includes(location.hash)?'join':mode==='front'&&location.hash==='#buffer'?'buffer':mode==='ejector'&&location.hash==='#interstage'?'assembly':lenses[mode]?.[0]||'assembly'
 const layers={...defaults,cells:mode!=='gas',lines:mode!=='return'&&mode!=='flow',...detailVisibility(lens)}
 return {mode,stroke:0,packs:[{...visiblePack},{...visiblePack}],transparent:false,services:lineNames.map((_,i)=>mode!=='heat'||i===2||i===4),lens,pose:sideProfile||(mode==='return'&&lens!=='drive')||mode==='flow'||lens==='join'?'side':'iso',idx:mode==='ejector'?1:0,half:!sideProfile&&lens!=='drive'&&!(mode==='overview'&&location.hash==='#compact')&&!['gas','heat'].includes(mode),traces:mode==='flow'||mode==='return'&&lens!=='drive'&&lens!=='split',layers,reset:0,playing:true,speed:1,step:0}
}
function Seq({values,chosen,on,aria}:{values:string[],chosen:number,on:(i:number)=>void,aria:string}){
 return <div className="seq" role="group" aria-label={aria}>{values.map((v,i)=><button key={v} aria-pressed={i===chosen} onClick={()=>on(i)}>{v}</button>)}</div>
}
function Block({title,children}:{title:string,children:ReactNode}){return <section className="block"><h3>{title}</h3>{children}</section>}
function Facts({rows}:{rows:(string|number)[][]}){return <dl>{rows.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
function Legend(){return <div className="legend">{Object.values(palette).map((v,i)=><span key={i}><i style={{background:v}}/>{['新风','热气','掺混气','排气'][i]}</span>)}</div>}
function StrokePanel({value,onMove,drive}:{value:number,onMove:(n:number)=>void,drive:boolean}){
 const [running,run]=useState(false)
 const limit=splitter.travel
 useEffect(()=>{
   if(!running)return
   let frame=0,time=performance.now(),phase=Math.acos(1-2*value/limit)
   const move=(now:number)=>{
     phase+=Math.min(100,now-time)*Math.PI/2400;time=now
     onMove(Math.round(5*limit*(1-Math.cos(phase)))/10)
     frame=requestAnimationFrame(move)
   }
   frame=requestAnimationFrame(move)
   return ()=>cancelAnimationFrame(frame)
 },[running])
 return <section className="block stroke">
   <div className="stroke-top"><label htmlFor="axial-stroke">分流环行程</label><output htmlFor="axial-stroke">{value.toFixed(1)} <small>mm</small></output></div>
   <input type="range" min="0" max={limit} step=".1" id="axial-stroke" value={value} onChange={e=>{run(false);onMove(+e.currentTarget.value)}}/>
   <div className="stroke-controls">
    <button onClick={()=>{run(false);onMove(0)}}>最前位</button>
    <button className="drive-play" aria-pressed={running} onClick={()=>run(!running)}>{running?<Pause size={14}/>:<Play size={14}/>}{running?'停止':'往复演示'}</button>
    <button onClick={()=>{run(false);onMove(limit)}}>最后位</button>
   </div>
   <Facts rows={drive?[['轴向执行机构','3 组 · 120°'],['导向方式','同轴滑套']]:[['唇口距堆后端面',noseOffset(value).toFixed(1)+' mm'],['回弯深度',splitter.turnDepth+' mm'],['局部中心体直径','Φ'+2*splitter.barrelR+' mm'],['回流环隙净高',(stages[0].ri-2-splitter.barrelR).toFixed(1)+' mm']]}/>
 </section>
}
function Dimensions({close}:{close:()=>void}){
 return <div className="shade" onClick={close}><article role="dialog" aria-label="结构尺寸" aria-modal="true" onClick={e=>e.stopPropagation()}>
 <button className="close" aria-label="关闭" onClick={close} autoFocus><X size={20}/></button><h2>紧凑型四级圆台电堆 · {coneAngle}°</h2>
 <p>内、外壁均沿气流方向收缩，半锥角为 {coneAngle}°。四级轴向长度和末级入口外径与原版一致，每级电堆的径向宽度沿轴向保持不变。下表长度单位为 mm。</p>
 <table><thead><tr>{['级次','中面外径','中面内径','径向宽度','轴向长度'].map(h=><th key={h}>{h}</th>)}</tr></thead>
 <tbody>{stages.map(d=><tr key={d.name}><th>{d.name}</th><td>{(2*d.nominalRo).toFixed(2)}</td><td>{(2*d.nominalRi).toFixed(2)}</td><td>{(d.ro-d.ri).toFixed(2)}</td><td>{d.span.toFixed(2)}</td></tr>)}</tbody></table>
 <h3>进出口尺寸</h3>
 <table><thead><tr>{['级次','入口外径','出口外径','入口内径','出口内径'].map(h=><th key={h}>{h}</th>)}</tr></thead>
 <tbody>{stages.map(d=><tr key={d.name}><th>{d.name}</th>{[d.frontRo,d.ro,d.frontRi,d.ri].map((v,k)=><td key={k}>{(2*v).toFixed(2)}</td>)}</tr>)}</tbody></table>
 <h3>轴向布置</h3><p>以首级取气段入口为零点。四级电堆合计 {stackLength.toFixed(2)} mm，计入取气、掺混和过渡段后共 {coolingLength.toFixed(2)} mm。</p>
 <table><thead><tr>{['级次','前置段','堆前位置','堆后位置','裸台阶','净高'].map(h=><th key={h}>{h}</th>)}</tr></thead>
 <tbody>{stages.map(d=><tr key={d.name}><th>{d.name}</th>{[d.pack,d.x-base,d.end-base].map((v,k)=><td key={k}>{v.toFixed(2)}</td>)}<td>{d.step?d.step.toFixed(2):'—'}</td><td>{d.netStep?d.netStep.toFixed(2):'—'}</td></tr>)}</tbody></table>
 <p>裸台阶取本级入口与上一级出口的外半径差。净高已扣除上一级单边 {wrap} mm 的包覆。Φ{splitD} 为内外涵分隔直径。</p>
 <h3>单片冷却流道</h3>
 <table><thead><tr>{['级次','入口数','出口数','入口宽','出口宽','整级面积 cm²'].map(h=><th key={h}>{h}</th>)}</tr></thead>
 <tbody>{stages.map(d=><tr key={d.name}><th>{d.name}</th><td>{d.holes}</td><td>{d.outletHoles}</td><td>{d.width.toFixed(3)}</td><td>{(d.width/2).toFixed(3)}</td><td>{d.area.toFixed(1)}</td></tr>)}</tbody></table>
 <p>模型在堆长中点布置分流脊。每条入口流道分为两条等宽出口流道，孔宽由方案 C 的有效流通面积、片数和中径孔高折算。</p>
 <h3>一级分流与回弯</h3><p>圆弧分流唇由三套沿周向均布的执行机构驱动。分流环向后移动 {splitter.travel} mm 时，唇口与电堆端面的距离从 {splitter.gap} mm 增至 {splitter.gap+splitter.travel} mm。金色波瓣隔板与导流壁固定。</p>
 <h3>前后端组件</h3><p>风扇 Φ{fanD}，空气经电机两端的通风窗进入一级堆前的离心压气机。叶轮 Φ{compressor.bladeD}，扩压器 Φ{compressor.diffuserD}，集气段出口接 Φ36 阴极进气管。末级之后为 100 mm 换热段和 115 mm 固定短喷口。</p>
 </article></div>
}
function App(){
 const [s,set]=useState(()=>init(address())), [projection,project]=useState(location.hash==='#projection'),[flat,diagram]=useState(true)
 const [large,expand]=useState(false),[dims,measure]=useState(false)
 const patch=(change:Partial<State>)=>set(old=>({...old,...change}))
 const {mode:m,lens,idx,pose,half,layers:l}=s
 const home=m==='overview',front=m==='front',pair=m==='pair',rec=m==='return',single=m==='single',flow=m==='flow',ej=m==='ejector',gas=m==='gas',heat=m==='heat'
 const flatFlow=flow&&flat,projected=home&&projection,view3D=!flatFlow&&!projected&&lens!=='diagram'
 const d=stages[idx],opts=lenses[m]
 const captions:Record<Mode,string>={overview:'四级圆台环形电堆 · 8.5°',front:lens==='join'?'主电机与堆前增压':lens==='buffer'?'一级堆前缓冲段 · 离心压气机':lens==='wheel'?'单级离心压气机':lens==='fan'?'风扇动叶与出口静叶':'轴流风扇与离心增压',pair:'一级与二级电堆',single:d.name+(lens==='split'?'电堆 · 一分二冷却流道':'圆台电堆与反应气路'),return:lens==='assembly'?'一级自回流通道':opt[lens],ejector:d.name+'波瓣引射器 · '+opt[lens],gas:lens==='assembly'?'四级并联供气与回氢':(lens==='connections'?d.name+' · ':'')+opt[lens],heat:lens==='assembly'?'末级换热与固定喷口':'双层蛛网式换热管路',flow:phases[s.step]}
 useEffect(()=>{
   function change(){const id=address();set(prev=>({...init(id),speed:prev.speed,stroke:prev.stroke}));project(location.hash==='#projection');diagram(true);expand(false);measure(false)}
   function key(e:KeyboardEvent){if(e.key==='Escape'){measure(false);expand(false)}}
   window.addEventListener('hashchange',change);window.addEventListener('keydown',key)
   return ()=>{window.removeEventListener('hashchange',change);window.removeEventListener('keydown',key)}
 },[])
 useEffect(()=>{document.querySelector('nav [aria-current]')?.scrollIntoView({block:'nearest',inline:'nearest'})},[m])
 function look(a:Lens){
   const start=init(m)
   const cut=!['fan','ring','web','separator','diagram','drive'].includes(a)&&!(gas&&a==='assembly')
   patch({...start,lens:a,idx,stroke:s.stroke,speed:s.speed,half:cut,traces:rec?a!=='drive'&&a!=='split':start.traces,pose:a==='connections'||a==='join'||rec&&a!=='drive'?'side':'iso',
     services:lineNames.map((_,i)=>a!=='web'||i===2||i===4),layers:{...start.layers,...detailVisibility(a),cells:gas?a==='connections':true,motor:a!=='wheel',compressorCase:a!=='wheel',nacelle:a!=='fan'}})
 }
 const toggle=(k:keyof Parts)=>patch({layers:{...l,[k]:!l[k]}})
 function list(keys:(keyof Parts)[]){
  return <div className="checks">{keys.map(k=><label key={k}><input type="checkbox" checked={l[k]} onChange={()=>toggle(k)}/>{(lens==='join'||lens==='buffer')&&k==='casing'?'一级取气段':heat&&k==='pipes'?'尾部中心体':(lens==='join'||lens==='buffer')&&k==='pipes'?'中心管与回流壁':(lens==='join'||lens==='buffer')&&k==='lines'?'阴极进气管':layerNames[k]}</label>)}</div>
 }
 const play=<div className="flex"><button className="play" onClick={()=>patch({playing:!s.playing})}>{s.playing?<Pause size={15}/>:<Play size={15}/>}{s.playing?'暂停':'播放'}</button><Seq aria="播放速度" values={['0.5×','1×','2×']} chosen={[.5,1,2].indexOf(s.speed)} on={n=>patch({speed:[.5,1,2][n]})}/></div>
 const service=(each:number[])=> <div className="services">{each.map(i=><div key={i} style={{'--line':lineColors[i]} as React.CSSProperties}><label><input type="checkbox" checked={s.services[i]} onChange={()=>patch({services:s.services.map((v,j)=>i===j?!v:v)})}/><i/>{lineNames[i]}</label><button onClick={()=>patch({services:s.services.map((_,j)=>each.filter(k=>s.services[k]).length===1&&s.services[i]||j===i)})}>{s.services[i]&&each.filter(k=>s.services[k]).length===1?'还原':'单独'}</button></div>)}</div>
 function packToggle(k:keyof PackLayers,i:number){patch({packs:s.packs.map((p,j)=>i===j?{...p,[k]:!p[k]}:p)})}
 const sizeInfo=single?[['中面外径 / 内径',(2*d.nominalRo).toFixed(2)+' / '+(2*d.nominalRi).toFixed(2)+' mm'],['入口外径 / 内径',(2*d.frontRo).toFixed(2)+' / '+(2*d.frontRi).toFixed(2)+' mm'],['出口外径 / 内径',(2*d.ro).toFixed(2)+' / '+(2*d.ri).toFixed(2)+' mm'],['半锥角',coneAngle+'°'],['径向宽度',(d.ro-d.ri).toFixed(2)+' mm'],['轴向堆长',d.span.toFixed(2)+' mm'],['单片入口 / 出口',d.holes+' / '+d.outletHoles],['入口宽 / 出口宽',d.width.toFixed(3)+' / '+(d.width/2).toFixed(3)+' mm'],['中径孔高',d.height.toFixed(2)+' mm']]:ej?[['波瓣数','24'],['峰谷差','16 mm'],['波瓣段 / 初混段','45 / 20 mm'],[idx?'取气台阶净高':'进气环隙',(idx?d.netStep:d.frontRo-compressor.seatR).toFixed(2)+' mm'],...(idx?[['冷气罩前伸',d.hoodLead+' mm']]:[]),['连续扩压段',d.diffuser.toFixed(2)+' mm']]:lens==='join'?[['风扇直径',fanD+' mm'],['叶轮进口位置','缓冲段内 '+(compressor.eye-base)+' mm'],['叶轮外径',compressor.bladeD+' mm'],['阴极进气管外径','36 mm']]:lens==='buffer'?[['叶轮进口直径',compressor.eyeD+' mm'],['叶轮外径',compressor.bladeD+' mm'],['扩压器直径',compressor.diffuserD+' mm'],['增压段管内径',2*compressor.sleeveRi+' mm'],['阴极进气管外径','36 mm']]:front?[['风扇直径',fanD+' mm'],['叶轮直径',compressor.bladeD+' mm'],['扩压器直径',compressor.diffuserD+' mm'],['主叶片 / 分流叶片','12 / 12']]:heat?[['换热段长度','100 mm'],['固定收敛段','115 mm'],['尾段总长','215 mm']]:[['风扇直径',fanD+' mm'],['内外涵分隔直径',splitD+' mm'],['电堆半锥角',coneAngle+'°'],['最大电堆外径',largestStackD.toFixed(2)+' mm'],['电堆合计长度',stackLength.toFixed(2)+' mm'],['冷却段长度',coolingLength.toFixed(2)+' mm'],['整机长度',end.toFixed(2)+' mm']]

 return <div className={'app'+(large?' cinema':'')}>
  <header><div className="brand"><Aperture size={27}/></div><h1>氢能燃料电池发动机</h1><span className="mark">FC110 · 紧凑型</span>
   <div className="head-meta"><i className="indicator"/>四级圆台电堆</div><button className="about" onClick={()=>measure(true)} title="结构尺寸"><Ruler size={17}/>结构尺寸</button>
  </header>
  <nav>{tabs.map(([id,label,Icon])=><a key={id} href={'#'+id} aria-current={m===id?'page':undefined} onClick={()=>{if(m===id)project(false)}}><Icon size={18}/>{label}</a>)}</nav>
  <main><div className="stage">
   {projected?<Projection/>:flatFlow?<Flow s={s}/>:lens==='diagram'?<Circuit/>:<Viewer s={s}/>}
   <div className="hud"><div className="caption"><i className="indicator"/>{projected?'迎风投影':captions[m]}</div><button className="expand" title={large?'还原窗口':'放大视图'} onClick={()=>expand(!large)}>{large?<Minimize size={17}/>:<Maximize size={17}/>}</button></div>
   <div className="bottom">
    {view3D||projected?<div className="player">{(['iso','side','end'] as Pose[]).map((k,j)=><button key={k} aria-pressed={!projected&&pose===k} onClick={()=>{project(false);patch({pose:k,reset:s.reset+1})}}>{['轴测','侧视','端视'][j]}</button>)}
      {home&&<button aria-pressed={projected} onClick={()=>project(!projected)}>迎风投影</button>}<b/>
      <button title="复位" onClick={()=>{project(false);patch({pose:init(m).pose,reset:s.reset+1})}}><RotateCcw size={15}/></button></div>:<span/>}
    {(flow||rec&&s.traces&&half)?<Legend/>:view3D?<div className="hint"><Move3d size={15}/>拖动旋转 · 滚轮缩放 · 右键平移</div>:null}
   </div>
  </div>
  <aside key={m} aria-label="观察设置"><div className="aside-head"><SlidersHorizontal size={20}/><h2>观察设置</h2></div>
   {opts&&<Block title="观察位置"><div className={front?'lens lens-front':opts.length===4?'lens':''}><Seq aria="观察位置" values={opts.map(k=>k==='assembly'?(front?'前端总成':rec?'全回路':gas?'全部管路':heat?'尾段总成':opt[k]):opt[k])} chosen={opts.indexOf(lens)} on={j=>look(opts[j])}/></div></Block>}
   {(ej||single||gas&&lens==='connections')&&<Block title="电堆级次"><Seq aria="电堆级次" values={labels} chosen={idx} on={i=>patch({idx:i})}/></Block>}
   {flow&&<><Block title="展示方式"><Seq aria="展示方式" values={['气路原理图','三维剖面']} chosen={flat?0:1} on={j=>diagram(!j)}/></Block>
   <Block title="气流路径"><div className="phases">{phases.map((v,i)=><button key={i} aria-pressed={s.step===i} onClick={()=>patch({step:i})}><span>0{i+1}</span>{v}</button>)}</div><div style={{marginTop:16}}>{play}</div></Block></>}
   {view3D&&!flow&&!(single&&lens==='split')&&!(ej&&lens!=='assembly'&&lens!=='ring')&&!(gas&&lens!=='assembly')&&<Block title="剖切方式">
    <Seq aria="剖切方式" values={['轴向半剖','完整外观']} chosen={half?0:1} on={j=>patch({half:j===0})}/>
   </Block>}
   {rec&&lens!=='near'&&<StrokePanel key={lens} value={s.stroke} onMove={stroke=>patch({stroke})} drive={lens==='drive'}/>}
   {rec&&half&&lens!=='drive'&&<section className="block motion"><label><input type="checkbox" checked={s.traces} onChange={()=>patch({traces:!s.traces})}/>显示自回流路径</label>{s.traces&&play}</section>}
   {home&&!projected&&<Block title="部件显隐">{list(['nacelle','adapter','inlet','compressorCase','compressor','casing','mix','cells','pipes','lines','tailDuct','nozzle'])}</Block>}
   {front&&<Block title="部件显隐">{list(lens==='join'?['fan','motor','adapter','inlet','compressorCase','compressor','pipes','lines','casing']:lens==='buffer'?['inlet','compressorCase','compressor','pipes','lines','casing']:lens==='wheel'?['compressorCase','compressor']:['nacelle','fan','stator','motor','adapter','inlet','compressorCase','compressor'])}</Block>}
   {pair&&<section className="block pack-controls"><div className="service-title"><h3>部件显隐</h3><button onClick={()=>patch({packs:[visiblePack,visiblePack],services:lineNames.map(()=>true),layers:defaults})}>全部显示</button></div>
    <div className="pack-table"><div className="pack-columns"><span/><b>一级</b><b>二级</b></div>
    {(Object.keys(packLayers) as (keyof PackLayers)[]).map(k=><div key={k}><span>{packLayers[k]}</span>{s.packs.map((p,j)=><label key={j}><input type="checkbox" aria-label={labels[j]+packLayers[k]} checked={p[k]} onChange={()=>packToggle(k,j)}/></label>)}</div>)}</div>
    <label className="pack-return"><input type="checkbox" checked={l.pipes} onChange={()=>toggle('pipes')}/>中心体与一级自回流</label></section>}
   {single&&<Block title="观察位置"><Seq aria="单级观察位置" values={['电堆与气路','流道分叉']} chosen={lens==='split'?1:0} on={i=>patch({lens:i?'split':'assembly',half:true,pose:'iso',transparent:false,layers:{...l,cells:true}})}/></Block>}
   {single&&lens!=='split'&&<Block title="电堆显示"><Seq aria="电堆显示" values={['实体','透明','隐藏']} chosen={!l.cells?2:s.transparent?1:0} on={i=>patch({layers:{...l,cells:i!==2},transparent:i===1})}/></Block>}
   {gas&&lens==='connections'&&<Block title="接口与集管"><Seq aria="接口与集管" values={['四角剖面','环形集管']} chosen={l.cells?0:1} on={i=>patch({layers:{...l,cells:!i},pose:i?'iso':'side'})}/></Block>}
   {gas&&lens==='assembly'&&<section className="block"><label><input type="checkbox" checked={l.cells} onChange={()=>toggle('cells')}/>显示电堆</label></section>}
   {((single&&lens!=='split'||pair)||gas&&lens!=='diagram'||heat)&&<section className="block pack-gases"><div className="service-title"><h3>管路显隐</h3><button onClick={()=>patch({services:lineNames.map(()=>true)})}>全部显示</button></div>
    {service(single||pair||lens==='connections'?[0,1,2,3]:lens==='separator'?[1,2,3,5]:heat?lens==='assembly'?[4,2,1,0,3,5]:[4,2,1,3,5]:[0,1,2,3,4,5])}</section>}
   {heat&&lens==='assembly'&&<Block title="部件显隐">{list(['cells','pipes','tailDuct','nozzle'])}</Block>}
   {rec&&lens!=='drive'&&<Block title="部件显隐">{list(['cells','pipes','mix','casing','lines'])}</Block>}
   {ej&&lens!=='lobes'&&<Block title="部件显隐"><div className="checks">{(lens==='assembly'?['mix','casing','cells']:['mix','pipes','casing']).map((k,j)=><label key={k}><input type="checkbox" checked={l[k as keyof Parts]} onChange={()=>toggle(k as keyof Parts)}/>{lens==='assembly'?['波瓣隔板与热侧内壁','冷侧导流壁与唇口','圆台环形电堆'][j]:['波瓣隔板','热侧内壁','冷侧导流壁与唇口'][j]}</label>)}</div></Block>}
   {(home||front||ej||single||heat)&&<Block title="几何尺寸"><Facts rows={sizeInfo}/></Block>}
  </aside></main>
  {dims&&<Dimensions close={()=>measure(false)}/>}
 </div>
}
createRoot(document.getElementById('root')!).render(<App/>)
