import {useEffect,useState,ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import {Aperture,Box,RefreshCw,Wind,Layers,Cylinder,Waypoints,RotateCcw,SlidersHorizontal,Maximize,Minimize,Pause,Play,Move3d,Network,Fan,ScanLine,Ruler,X} from 'lucide-react'
import Viewer from './Viewer'
import {vaneEnd,motion} from './linkage'
import {firstEdge,firstReach} from './firstGate'
import {mixerDims,edgeAreas} from './mixer'
import Flow from './Flow'
import {flowRouting} from './routing'
import Circuit from './Circuit'
import {lineColors,lineNames} from './circuit3d'
import Projection from './Projection'
import {Mode,Lens,State,Pose,Layers as Parts,labels,stages,PackLayers,packLayers,visiblePack,defaults,palette,layerNames,phases,base,end,stackLength,coolingLength,largestStackD,wrap,splitD,compressor,fanD,coneAngle,splitter} from './design'
import './styles.css'

const tabs=[
 ['overview','整机总览',Box],['front','推进与增压',Fan],['pair','一级与二级电堆',Layers],['single','单级电堆与气路',Cylinder],['return','一级自回流',RefreshCw],['ejector','波瓣引射器',Waypoints],['gas','反应气管路',Network],['heat','尾段换热器',ScanLine],['flow','气流演示',Wind]
] as const
const flowPreset=()=>/^#flow-(first|bypass)(-map)?$/.exec(location.hash)
const diagramView=()=>!flowPreset()||location.hash.endsWith('-map')
function address():Mode{
 const id=location.hash.slice(1)
 if(flowPreset())return 'flow'
 if(id==='compressor'||id==='buffer'||id==='motor')return 'front'
 if(id==='splitter'||id==='return-near')return 'return'
 if(/^(?:drive(?:-[34])?|actuator)$/.test(id))return 'ejector'
 if(/^interstage(?:-[2-4](?:-max)?)?$/.test(id))return 'ejector'
 if(id==='channels')return 'single'
 if(id==='frustum'||id==='profile')return 'overview'
 return id==='projection'?'overview':tabs.find(t=>t[0]===id)?.[0]||'overview'
}
const lenses:Partial<Record<Mode,Lens[]>>={
 front:['assembly','fan','join','buffer','wheel'],return:['assembly','near','split'],ejector:['sector','ring','lobes','assembly'],
 gas:['assembly','connections','separator','diagram'],heat:['web','assembly']
}
const opt:Record<Lens,string>={drive:'驱动近景',assembly:'安装位置',sector:'轴向剖面',lobes:'波瓣尾缘',ring:'完整环道',near:'前端回弯',split:'堆后分流',wheel:'离心叶轮',join:'电机与进气',buffer:'堆前增压',fan:'风扇静叶',heat:'液氢预热',connections:'四角接口',separator:'分水回氢',diagram:'系统原理图',web:'蛛网管束'}
// Keep the compact stage visible from both sides when inspecting it on its own.
const detailVisibility=(lens:Lens)=>({inlet:lens!=='buffer',pipes:lens!=='buffer',casing:lens!=='buffer'})
function init(mode:Mode):State{
 const section=mode==='ejector'?location.hash.match(/^#interstage(?:-([2-4])(?:-max)?)?$/):null
 const sideProfile=mode==='overview'&&['#frustum','#profile'].includes(location.hash)
 const lens=mode==='ejector'&&/^#(drive|actuator)/.test(location.hash)?'drive':mode==='return'&&location.hash==='#splitter'?'split':mode==='return'&&location.hash==='#return-near'?'near':mode==='single'&&location.hash==='#channels'?'split':mode==='front'&&['#compressor','#motor'].includes(location.hash)?'join':mode==='front'&&location.hash==='#buffer'?'buffer':section?'assembly':lenses[mode]?.[0]||'assembly'
 const layers={...defaults,cells:mode!=='gas',lines:mode!=='return'&&mode!=='flow',...detailVisibility(lens)}
 return {mode,sync:false,firstGate:0,openings:[0,0],packs:[{...visiblePack},{...visiblePack}],transparent:false,services:lineNames.map((_,i)=>mode!=='heat'||i===2||i===4),lens,pose:sideProfile||section?.[1]||mode==='return'||mode==='flow'||lens==='join'?'side':'iso',idx:mode==='ejector'?Number(section?.[1]||(location.hash==='#drive-4'?4:3))-1:0,half:!sideProfile&&!(mode==='overview'&&location.hash==='#compact')&&!['gas','heat'].includes(mode),traces:mode==='flow'||mode==='return'&&lens==='assembly',layers,reset:0,playing:true,speed:1,step:0}
}
// Inspection links can show the end stop without changing normal navigation.
function openView(prev?:State):State{
 const s=init(address())
 if(prev){
   s.speed=prev.speed
   s.firstGate=prev.firstGate
   s.openings=[...prev.openings]
   s.sync=prev.sync
 }
 const preset=flowPreset()
 if(preset){
   s.firstGate=100
   s.sync=preset[1]==='bypass'
   s.openings=s.sync?[100,100]:[0,0]
 }
 if(s.mode==='ejector'&&location.hash.endsWith('-max')){
   if(s.idx===1)s.firstGate=100
   else if(s.sync)s.openings=[100,100]
   else s.openings[s.idx-2]=100
 }
 return s
}
function Seq({values,chosen,on,aria}:{values:string[],chosen:number,on:(i:number)=>void,aria:string}){
 return <div className="seq" role="group" aria-label={aria}>{values.map((v,i)=><button key={v} aria-pressed={i===chosen} onClick={()=>on(i)}>{v}</button>)}</div>
}
function Block({title,children}:{title:string,children:ReactNode}){return <section className="block"><h3>{title}</h3>{children}</section>}
function Facts({rows}:{rows:(string|number)[][]}){return <dl>{rows.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
function Legend({full}:{full:boolean}){return <div className="legend">{Object.values(palette).slice(0,full?5:4).map((v,i)=><span key={i}><i style={{background:v}}/>{['新风','热气','掺混气','排气','旁通'][i]}</span>)}</div>}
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
 <h3>一级分流与回弯</h3><p>固定圆弧分流唇距一级电堆出口 {splitter.gap} mm，回弯深度 {splitter.turnDepth} mm。正常掺混时，部分热气沿中心体返回一级入口，其余送至二级。固定回弯壁与活动壳在上缘分开。活动壳前缘到后铰轴的轴向距离为 {firstReach} mm，连杆上端铰接在壳体背面。活动壳外摆时，固定唇后方的开口通向中心旁通道。演示中，一级外扩到 100% 时，热气全部经旁通道排向尾段，自回流和送往二级的支路同时关闭。</p>
 <h3>级间波瓣与扩压段</h3><p>二级入口保留原有金色波瓣。三级和四级入口的蓝板与灰色波瓣刚性连接，共用堆面上的前铰轴。初始位置下，两级蓝板均长 {vaneEnd} mm，灰色波瓣分别长 {stages[2].throat-vaneEnd} mm 和 {stages[3].throat-vaneEnd} mm。两组隔板的轴向总长分别为 {stages[2].foilLength} mm 和 {stages[3].foilLength} mm。扩压段在电堆前 {stages[1].outletLand} mm 处结束，随后平顺接入电堆流道。</p>
 <h3>级间可变掺混与旁通</h3><p>二级和三级出口各有三支周向均布的电动推杆。推杆回缩时，同步环向下游移动，通过短连杆带动下板，再由长连杆拉动蓝板与波瓣一起向轴心收拢。长导流板向下翻转，在它与后方弧面之间打开旁通通道。演示按理想分流显示，行程达到 100% 时热气全部旁通，忽略波瓣与后壁间隙的漏流。中心套筒在一级回弯处终止，旁通气沿管组外侧流至四级出口，与末级热气汇合后进入液氢换热段。</p>
 <h3>尾缘开口面积</h3><p>在波瓣尾缘的各个周向位置，分别取外壁至尾缘、尾缘至下游导流壁的开口。尾缘移到导流壁前方时，按后壁前缘半径计算热侧开口。将各处开口，投影到垂直于发动机轴线的平面后累加。显示值为几何毛面积，未扣除零件的局部遮挡。开度表示机构行程，实际流量还取决于压差与流阻。</p>
 <h3>前后端组件</h3><p>风扇 Φ{fanD}，空气经电机两端的通风窗进入一级堆前的离心压气机。叶轮 Φ{compressor.bladeD}，扩压器 Φ{compressor.diffuserD}，集气段出口接 Φ36 阴极进气管。末级之后为 100 mm 换热段和 115 mm 固定短喷口。</p>
 </article></div>
}
const bays=['二级至三级','三级至四级']
function App(){
 const [s,set]=useState(()=>openView()), [projection,project]=useState(location.hash==='#projection'),[flat,diagram]=useState(diagramView)
 const [large,expand]=useState(false),[dims,measure]=useState(false)
 const [lastBay,remember]=useState(0),[demo,animate]=useState(false)
 const patch=(change:Partial<State>)=>set(old=>({...old,...change}))
 const {mode:m,lens,idx,pose,half,layers:l}=s
 const home=m==='overview',front=m==='front',pair=m==='pair',rec=m==='return',single=m==='single',flow=m==='flow',ej=m==='ejector',gas=m==='gas',heat=m==='heat'
 const flatFlow=flow&&flat,projected=home&&projection,view3D=!flatFlow&&!projected&&lens!=='diagram'
 const d=stages[idx],opts=lenses[m]
 const route=flowRouting(s)
 const stepName=(i:number)=>i===1&&!route.returning?'一级直排':phases[i]
 const firstRoute=!route.returning?'一级热气全部旁通，不回流、不进二级。':
   route.bypass[0]?'一级热气分为自回流、送二级和旁通三路。':'一级热气部分自回流，其余送二级。'
 const captions:Record<Mode,string>={overview:'四级圆台环形电堆 · 8.5°',front:lens==='join'?'主电机与堆前增压':lens==='buffer'?'一级堆前缓冲段 · 离心压气机':lens==='wheel'?'单级离心压气机':lens==='fan'?'风扇动叶与出口静叶':'轴流风扇与离心增压',pair:'一级与二级电堆',single:d.name+(lens==='split'?'电堆 · 一分二冷却流道':'圆台电堆与反应气路'),return:lens==='assembly'?(route.returning?'一级自回流通道':'一级直排通道'):opt[lens],ejector:lens==='drive'?bays[idx-2]+' · 推杆与同步环':idx>=2&&(lens==='assembly'||lens==='sector')?bays[idx-2]+' · 联动分流板':idx===1&&lens!=='lobes'?'一级至二级 · 外扩导流壳':d.name+'波瓣引射器 · '+opt[lens],gas:lens==='assembly'?'四级并联供气与回氢':(lens==='connections'?d.name+' · ':'')+opt[lens],heat:lens==='assembly'?'末级换热与固定喷口':'双层蛛网式换热管路',flow:stepName(s.step)}
 useEffect(()=>{
   function change(){set(prev=>openView(prev));project(location.hash==='#projection');diagram(diagramView());expand(false);measure(false)}
   function key(e:KeyboardEvent){if(e.key==='Escape'){measure(false);expand(false)}}
   window.addEventListener('hashchange',change);window.addEventListener('keydown',key)
   return ()=>{window.removeEventListener('hashchange',change);window.removeEventListener('keydown',key)}
 },[])
 useEffect(()=>{document.querySelector('nav [aria-current]')?.scrollIntoView({block:'nearest',inline:'nearest'})},[m])
 function look(a:Lens){
   const start=init(m)
   const cut=!['fan','ring','web','separator','diagram'].includes(a)&&!(gas&&a==='assembly')
   patch({...start,firstGate:s.firstGate,openings:s.openings,sync:s.sync,lens:a,idx,speed:s.speed,half:cut,traces:rec?a!=='split':start.traces,pose:a==='connections'||a==='join'||rec?'side':'iso',
     services:lineNames.map((_,i)=>a!=='web'||i===2||i===4),layers:{...start.layers,...detailVisibility(a),cells:gas?a==='connections':true,motor:a!=='wheel',compressorCase:a!=='wheel',nacelle:a!=='fan'}})
 }
 const first=ej&&idx===1&&lens!=='lobes'
 const liftDemo=first||rec||pair
 const actuated=ej&&idx>=2
 const position=actuated?motion(mixerDims(idx).inMid,s.openings[idx-2]):null
 const areas=actuated?edgeAreas(mixerDims(idx),s.openings[idx-2]):null
 const zero=actuated?motion(mixerDims(idx).inMid,0):null
 useEffect(()=>{animate(false)},[idx,m,lens,s.sync])
 useEffect(()=>{
   if(!demo||(!actuated&&!liftDemo))return
   let timer=0,then=performance.now(),elapsed=0
   const start=liftDemo?s.firstGate:s.openings[idx-2],phase=Math.acos(1-start/50)
   function tick(now:number){
     elapsed+=Math.max(0,Math.min(now-then,95));then=now
     const n=Math.round(50-50*Math.cos(phase+elapsed*Math.PI/2400))
     set(old=>old.mode!==m||old.idx!==idx?old:liftDemo?(old.firstGate===n?old:{...old,firstGate:n}):old.openings[idx-2]===n?old:{...old,
       openings:old.sync?[n,n]:idx===2?[n,old.openings[1]]:[old.openings[0],n]})
     timer=requestAnimationFrame(tick)
   }
   timer=requestAnimationFrame(tick)
   return ()=>cancelAnimationFrame(timer)
 },[demo,actuated,liftDemo,m,idx,s.sync,lens])
 const liftControl=(home&&!projected||flow||pair||rec||first)&&<section className="block first-gate">
   <div className="link-title"><h3>一级至二级 · 外扩壳</h3><output>{s.firstGate}<small>%</small></output></div>
   <input id="firstGate" type="range" aria-label="一级出口外扩行程" min={0} max={100} step={1} value={s.firstGate}
     style={{'--open':s.firstGate+'%'} as React.CSSProperties} onChange={e=>{animate(false);patch({firstGate:e.currentTarget.valueAsNumber})}}/>
   <div className="ends"><span>正常掺混</span><span>{flow?'全旁通':'最大外扩'}</span></div>
   {(flow||rec||first)&&<p>{firstRoute}</p>}
   {(first||rec||pair)&&<div className="drive-actions">
     <button onClick={()=>animate(!demo)} aria-pressed={demo}>{demo?<Pause size={15}/>:<Play size={15}/>}{demo?'暂停联动':'演示联动'}</button>
     <button onClick={()=>{animate(false);patch({firstGate:s.firstGate===100?0:100})}}>{s.firstGate===100?'复位':'最大外扩'}</button>
   </div>}
   {first&&<Facts rows={[[ '前缘外扩',(firstEdge(s.firstGate).r-firstEdge(0).r).toFixed(1)+' mm'],['前缘后移',(firstEdge(s.firstGate).x-firstEdge(0).x).toFixed(1)+' mm']]}/>}
 </section>
 const bypass=(home&&!projected||flow||actuated)&&<section className="block bypass">
   <div className="link-title"><h3>旁通开度</h3><label><input type="checkbox" checked={s.sync} onChange={e=>{
     const sync=e.target.checked,value=s.openings[ej?idx-2:lastBay]
     patch({sync,openings:sync?[value,value]:s.openings})
   }}/>同步调节</label></div>
   {bays.map((name,j)=><div className="control-row" key={name}>
     <label htmlFor={'bay'+j} className={ej&&idx===j+2?'current':''}>{name}<output>{s.openings[j]}<small>%</small></output></label>
     <input id={'bay'+j} type="range" aria-label={name+'旁通开度'} min={0} max={100} step={1} value={s.openings[j]}
       style={{'--open':s.openings[j]+'%'} as React.CSSProperties} onChange={e=>{
         const n=e.currentTarget.valueAsNumber
         animate(false);remember(j)
         patch({openings:s.sync?[n,n]:j===0?[n,s.openings[1]]:[s.openings[0],n],idx:ej&&!s.sync?j+2:idx})
       }}/>
   </div>)}
   <div className="ends"><span>正常掺混</span><span>{flow?'全旁通':'最大旁通'}</span></div>
   {ej&&<div className="vanes"><span>前段 · 可动矢量板</span><span>后段 · 联动波瓣</span></div>}
   {position&&zero&&areas?<div className="drive-panel">
     <div className="drive-actions">
       <button onClick={()=>animate(!demo)} aria-pressed={demo}>{demo?<Pause size={15}/>:<Play size={15}/>}{demo?'暂停联动':'演示联动'}</button>
       <button onClick={()=>look(lens==='drive'?'sector':'drive')}><ScanLine size={16}/>{lens==='drive'?'联动全貌':'驱动近景'}</button>
     </div>
     <Facts rows={lens==='drive'?[['推杆回缩',(position.ring.x-zero.ring.x).toFixed(2)+' mm'],['蓝板右端内收',(zero.tip.r-position.tip.r).toFixed(2)+' mm'],['波瓣尾缘内收',areas.drop.toFixed(2)+' mm']]:[
      ['波瓣尾缘内收',areas.drop.toFixed(2)+' mm'],['热侧开口投影面积',areas.hot.toFixed(1)+' cm²'],['冷侧开口投影面积',areas.cold.toFixed(1)+' cm²']
     ]}/>
     <p>{lens==='drive'?'三支电动推杆带动同步环，短连杆牵动下板，长连杆带动蓝板和波瓣。':'蓝板带动波瓣内收，长导流板同步下翻。演示中，行程达到 100% 时，下一级只进新风。'}</p>
   </div>:<p>百分比表示机构行程。100% 按全旁通演示，热气直达四级出口，在换热器前汇合。</p>}
 </section>
 const toggle=(k:keyof Parts)=>patch({layers:{...l,[k]:!l[k]}})
 function list(keys:(keyof Parts)[]){
  return <div className="checks">{keys.map(k=><label key={k}><input type="checkbox" checked={l[k]} onChange={()=>toggle(k)}/>{(lens==='join'||lens==='buffer')&&k==='casing'?'一级取气段':heat&&k==='pipes'?'尾部中心体':(lens==='join'||lens==='buffer')&&k==='pipes'?'中心管与回流壁':(lens==='join'||lens==='buffer')&&k==='lines'?'阴极进气管':layerNames[k]}</label>)}</div>
 }
 const play=<div className="flex"><button className="play" onClick={()=>patch({playing:!s.playing})}>{s.playing?<Pause size={15}/>:<Play size={15}/>}{s.playing?'暂停':'播放'}</button><Seq aria="播放速度" values={['0.5×','1×','2×']} chosen={[.5,1,2].indexOf(s.speed)} on={n=>patch({speed:[.5,1,2][n]})}/></div>
 const service=(each:number[])=> <div className="services">{each.map(i=><div key={i} style={{'--line':lineColors[i]} as React.CSSProperties}><label><input type="checkbox" checked={s.services[i]} onChange={()=>patch({services:s.services.map((v,j)=>i===j?!v:v)})}/><i/>{lineNames[i]}</label><button onClick={()=>patch({services:s.services.map((_,j)=>each.filter(k=>s.services[k]).length===1&&s.services[i]||j===i)})}>{s.services[i]&&each.filter(k=>s.services[k]).length===1?'还原':'单独'}</button></div>)}</div>
 function packToggle(k:keyof PackLayers,i:number){patch({packs:s.packs.map((p,j)=>i===j?{...p,[k]:!p[k]}:p)})}
 const sizeInfo=single?[['中面外径 / 内径',(2*d.nominalRo).toFixed(2)+' / '+(2*d.nominalRi).toFixed(2)+' mm'],['入口外径 / 内径',(2*d.frontRo).toFixed(2)+' / '+(2*d.frontRi).toFixed(2)+' mm'],['出口外径 / 内径',(2*d.ro).toFixed(2)+' / '+(2*d.ri).toFixed(2)+' mm'],['半锥角',coneAngle+'°'],['径向宽度',(d.ro-d.ri).toFixed(2)+' mm'],['轴向堆长',d.span.toFixed(2)+' mm'],['单片入口 / 出口',d.holes+' / '+d.outletHoles],['入口宽 / 出口宽',d.width.toFixed(3)+' / '+(d.width/2).toFixed(3)+' mm'],['中径孔高',d.height.toFixed(2)+' mm']]:ej?[['波瓣数','24'],['峰谷差','16 mm'],...(idx>=2?[['蓝板 / 波瓣初始轴长',vaneEnd+' / '+(d.throat-vaneEnd)+' mm'],['初混段',d.initialMix+' mm']]:[['波瓣段 / 初混段',d.foilLength+' / '+d.initialMix+' mm']]),[idx?'取气台阶净高':'进气环隙',(idx?d.netStep:d.frontRo-compressor.seatR).toFixed(2)+' mm'],...(idx?[['冷气罩前伸',d.hoodLead+' mm']]:[]),['连续扩压段',d.diffuser.toFixed(2)+' mm'],...(d.outletLand?[['扩压末端距堆面',d.outletLand+' mm']]:[])]:lens==='join'?[['风扇直径',fanD+' mm'],['叶轮进口位置','缓冲段内 '+(compressor.eye-base)+' mm'],['叶轮外径',compressor.bladeD+' mm'],['阴极进气管外径','36 mm']]:lens==='buffer'?[['叶轮进口直径',compressor.eyeD+' mm'],['叶轮外径',compressor.bladeD+' mm'],['扩压器直径',compressor.diffuserD+' mm'],['增压段管内径',2*compressor.sleeveRi+' mm'],['阴极进气管外径','36 mm']]:front?[['风扇直径',fanD+' mm'],['叶轮直径',compressor.bladeD+' mm'],['扩压器直径',compressor.diffuserD+' mm'],['主叶片 / 分流叶片','12 / 12']]:heat?[['换热段长度','100 mm'],['固定收敛段','115 mm'],['尾段总长','215 mm']]:[['风扇直径',fanD+' mm'],['内外涵分隔直径',splitD+' mm'],['电堆半锥角',coneAngle+'°'],['最大电堆外径',largestStackD.toFixed(2)+' mm'],['电堆合计长度',stackLength.toFixed(2)+' mm'],['冷却段长度',coolingLength.toFixed(2)+' mm'],['整机长度',end.toFixed(2)+' mm']]

 return <div className={'app'+(large?' cinema':'')}>
  <header><div className="brand"><Aperture size={27}/></div><h1>氢能燃料电池发动机</h1><span className="mark">FC110 · 可变掺混</span>
   <div className="head-meta"><i className="indicator"/>四级圆台电堆</div><button className="about" onClick={()=>measure(true)} title="结构尺寸"><Ruler size={17}/>结构尺寸</button>
  </header>
  <nav>{tabs.map(([id,label,Icon])=><a key={id} href={'#'+id} aria-current={m===id?'page':undefined} onClick={()=>{if(m===id)project(false)}}><Icon size={18}/>{label}</a>)}</nav>
  <main><div className="stage">
   {projected?<Projection/>:flatFlow?<Flow s={s} caption={captions.flow}/>:lens==='diagram'?<Circuit/>:<Viewer s={s}/>}
   <div className="hud"><div className="caption"><i className="indicator"/>{projected?'迎风投影':captions[m]}</div><button className="expand" title={large?'还原窗口':'放大视图'} onClick={()=>expand(!large)}>{large?<Minimize size={17}/>:<Maximize size={17}/>}</button></div>
   <div className="bottom">
    {view3D||projected?<div className="player">{(['iso','side','end'] as Pose[]).map((k,j)=><button key={k} aria-pressed={!projected&&pose===k} onClick={()=>{project(false);patch({pose:k,reset:s.reset+1})}}>{['轴测','侧视','端视'][j]}</button>)}
      {home&&<button aria-pressed={projected} onClick={()=>project(!projected)}>迎风投影</button>}<b/>
      <button title="复位" onClick={()=>{project(false);patch({pose:init(m).pose,reset:s.reset+1})}}><RotateCcw size={15}/></button></div>:<span/>}
    {(flow||rec&&s.traces&&half)?<Legend full={flow||route.bypass[0]}/>:view3D?<div className="hint"><Move3d size={15}/>拖动旋转 · 滚轮缩放 · 右键平移</div>:null}
   </div>
  </div>
  <aside key={m} aria-label="观察设置"><div className="aside-head"><SlidersHorizontal size={20}/><h2>观察设置</h2></div>
   {liftControl}
   {bypass}
   {opts&&<Block title="观察位置"><div className={front?'lens lens-front':opts.length===4?'lens':''}><Seq aria="观察位置" values={opts.map(k=>k==='assembly'?(front?'前端总成':rec?'全回路':gas?'全部管路':heat?'尾段总成':opt[k]):opt[k])} chosen={opts.indexOf(lens)} on={j=>look(opts[j])}/></div></Block>}
   {(ej||single||gas&&lens==='connections')&&<Block title="电堆级次"><Seq aria="电堆级次" values={labels} chosen={idx} on={i=>patch({idx:i,lens:lens==='drive'&&i<2?'sector':lens})}/></Block>}
   {flow&&<><Block title="展示方式"><Seq aria="展示方式" values={['气路原理图','三维剖面']} chosen={flat?0:1} on={j=>diagram(!j)}/></Block>
   <Block title="气流路径"><div className="phases">{phases.map((_,i)=><button key={i} aria-pressed={s.step===i} onClick={()=>patch({step:i})}><span>0{i+1}</span>{stepName(i)}</button>)}</div><div style={{marginTop:16}}>{play}</div></Block></>}
   {view3D&&!flow&&!(single&&lens==='split')&&!(ej&&lens!=='assembly'&&lens!=='ring')&&!(gas&&lens!=='assembly')&&<Block title="剖切方式">
    <Seq aria="剖切方式" values={['轴向半剖','完整外观']} chosen={half?0:1} on={j=>patch({half:j===0})}/>
   </Block>}
   {rec&&half&&<section className="block motion"><label><input type="checkbox" checked={s.traces} onChange={()=>patch({traces:!s.traces})}/>显示一级气流路径</label>{s.traces&&play}</section>}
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
   {rec&&<Block title="部件显隐">{list(['cells','pipes','mix','casing','lines'])}</Block>}
   {ej&&lens!=='lobes'&&<Block title="部件显隐"><div className="checks">{(lens==='assembly'?['mix','casing','cells']:['mix','pipes','casing']).map((k,j)=><label key={k}><input type="checkbox" checked={l[k as keyof Parts]} onChange={()=>toggle(k as keyof Parts)}/>{lens==='assembly'?['波瓣隔板与热侧内壁','冷侧导流壁与唇口','圆台环形电堆'][j]:[idx>=2?'矢量板与波瓣':'波瓣隔板',idx>=2?'下导流板与驱动机构':'热侧内壁','冷侧导流壁与唇口'][j]}</label>)}{lens==='assembly'&&idx>=1&&<label><input type="checkbox" checked={l.pipes} onChange={()=>toggle('pipes')}/>{idx===1?'一级回流壁与管路':'中心管路与管夹'}</label>}</div></Block>}
   {(home||front||ej||single||heat)&&<Block title="几何尺寸"><Facts rows={sizeInfo}/></Block>}
  </aside></main>
  {dims&&<Dimensions close={()=>measure(false)}/>}
 </div>
}
createRoot(document.getElementById('root')!).render(<App/>)


