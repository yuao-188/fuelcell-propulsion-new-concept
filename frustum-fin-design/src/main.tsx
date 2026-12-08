import { createRoot } from 'react-dom/client';
import { useEffect, useState, type CSSProperties } from 'react';
import { Aperture, ArrowDownToLine, ArrowUpFromLine, Box, Check, Layers3, Move3D, Pause, Play, RotateCcw, SlidersHorizontal, Wind } from 'lucide-react';
import Viewer, { type Mode, type Layers, type Pose } from './Viewer';
import { STAGES } from './stacks';
import { FIN_INNER_OVERHANG } from './plate';
import './styles.css';

const views = [
  { id: 'all', title: '整机总览', icon: Box },
  { id: 'preheat', title: '一级进气', icon: Aperture },
  { id: 'cell', title: '单电池翅片', icon: Layers3 },
  { id: 'pair', title: '两级换热气流', icon: Wind }
] as const;
const captions: Record<Mode, string> = {
  all: '五级凸台电堆', preheat: '电机散热翅片、压气机与一级入口', cell: '单电池局部剖面与外置活动翅片', pair: '一级电堆 → 二级冷却入口'
};
const layerNames: [keyof Layers, string][] = [
  ['nacelle', '前端短机匣'], ['compressorCase','压气机锥壳与固定翅片'],
  ['stacks','电堆与活动翅片'], ['hood','固定进气罩与内导流罩'], ['pipes','中央管路']
];
const initialLayers: Layers = {nacelle:true, compressorCase:true, stacks:true, hood:true, pipes:true};
const numerals = ['一','二','三','四','五'];
function fromHash(): Mode {
  const value = location.hash.slice(1);
  return views.find(v=>v.id===value)?.id ?? 'all';
}

function App() {
  const [mode,setMode] = useState<Mode>(fromHash);
  const [travel,setTravel] = useState(0);
  const [sections,setSections] = useState({all:false,cell:false,pair:true,preheat:true});
  const section=sections[mode];
  const [layers,setLayers] = useState<Layers>(initialLayers);
  const [playing,setPlaying] = useState(true);
  const [marks,setMarks] = useState(true);
  const [pose,setPose] = useState<Pose>('perspective');
  const [reset,setReset] = useState(0);
  const animates = mode==='preheat'||mode==='pair';
  useEffect(()=>{
    const update = () => { setMode(fromHash()); setPose('perspective'); setReset(n=>n+1); };
    window.addEventListener('hashchange',update);
    return ()=>window.removeEventListener('hashchange',update);
  },[]);
  function selectView(next:Mode) {
    if(location.hash==='#'+next){ setPose('perspective');setReset(n=>n+1); }
    else location.hash=next;
  }
  const percent = Math.round(travel*100);
  const extension = Number((travel * STAGES[0].finTravel).toFixed(1));
  const cellFinWidth = Math.round(STAGES[0].finRear - STAGES[0].finFront);
  return <div className="app">
    <header className="topbar">
      <div className="identity"><div className="brand"><Aperture size={25} strokeWidth={1.6}/></div><h1>氢能燃料电池发动机</h1></div>
      <span className="variant"><i/>五级翅片构型</span>
    </header>
    <nav className="view-tabs" aria-label="模型视图">
      {views.map(({id,title,icon:Icon})=><button key={id} aria-pressed={mode===id} onClick={()=>selectView(id)}><Icon size={16}/>{title}</button>)}
    </nav>
    <main>
      <section className="stage" aria-label={captions[mode]}>
        <div className="stage-title"><span className="signal"/><strong>{captions[mode]}</strong></div>
        <Viewer mode={mode} travel={travel} section={section} layers={layers} pose={pose} reset={reset} playing={playing} marks={marks}/>
        <div className="view-tools"><div className="cam-tools" aria-label="视角">{([['perspective','轴测'],['side','侧视'],['end','端视']] as const).map(([id,label])=><button key={id} aria-pressed={pose===id} onClick={()=>{setPose(id);setReset(n=>n+1);}}>{label}</button>)}<span/><button aria-label="复位视角" title="复位视角" onClick={()=>{setPose('perspective');setReset(n=>n+1);}}><RotateCcw size={14}/></button></div>
        <span className="orbit-hint"><Move3D size={14}/>拖动旋转 · 滚轮缩放</span></div>
      </section>
      <aside>
        <div className="panel-title"><SlidersHorizontal size={17}/><h2>观察设置</h2></div>
        <section className="control-block">
          <div className="section-title"><h3>活动翅片行程</h3><output htmlFor="travel">{extension}<small> mm</small></output></div>
          <input id="travel" type="range" aria-label="活动翅片行程" aria-valuetext={`${percent}%，伸出 ${extension} 毫米`} min="0" max="100" step="1" value={percent} style={{'--progress':percent+'%'} as CSSProperties} onChange={e=>setTravel(e.currentTarget.valueAsNumber/100)}/>
          <div className="ends"><button aria-pressed={percent===0} onClick={()=>setTravel(0)}><ArrowDownToLine size={13}/>常态收回</button><button aria-pressed={percent===100} onClick={()=>setTravel(1)}><ArrowUpFromLine size={13}/>高空展开</button></div>
        </section>
        {mode!=='cell'&&<section className="control-block"><h3>剖切方式</h3><div className="seg">{[true,false].map(val=><button key={String(val)} aria-pressed={section===val} onClick={()=>setSections(old=>({...old,[mode]:val}))}>{val?'轴向半剖':'完整外观'}</button>)}</div></section>}
        {mode==='all'&&<section className="control-block"><h3>电堆轴向尺寸</h3><div className="stage-list">{STAGES.map((s,i)=><div key={s.index}><span><b>{numerals[i]}</b>级</span><div className="dim-line"><i style={{width:Math.round(s.length/240*100)+'%'}}/></div><span>{Number(s.length.toFixed(1))} mm</span></div>)}</div><p className="note">相邻电堆端面净距 80 mm</p></section>}
        {mode==='cell'&&<section className="control-block"><h3>一级单片</h3><p>翅片装在双极板背向膜电极的一面，宽 {cellFinWidth} mm，占极板轴向宽度的 40%。收回时外端与极板外缘齐平，内端伸入中央孔 {FIN_INNER_OVERHANG} mm。展开时外端越过极板外缘 {STAGES[0].finTravel} mm。</p></section>}
        {animates&&<section className="control-block"><div className="section-title"><h3>气流路径</h3><button className="play" aria-label={playing?'暂停气流':'播放气流'} onClick={()=>setPlaying(!playing)}>{playing?<Pause size={13}/>:<Play size={13}/>} {playing?'暂停':'播放'}</button></div><ul className="legend"><li><i className="cold"/>外侧冷却来流</li><li><i className="hot"/>{mode==='pair'?'受热气流进入二级冷却通道':'受热气流进入一级冷却通道'}</li>{mode==='pair'&&<li><i className="exhaust"/>一级堆内排气进入中心导流道</li>}</ul><p>{mode==='pair'?'来流沿一级单片外缘掠过活动翅片，再由二级固定罩导入板间冷却通道。':'空气沿金色主电机的轴向翅片流动，接着掠过压气机锥壳上的固定翅片，再进入一级电堆。'}</p><p className="note">颜色示意空气吸热过程。</p></section>}
        {(mode==='all'||mode==='preheat')&&<details className="control-block layer-block"><summary>部件显隐</summary><div>{layerNames.map(([id,label])=><label className="check" key={id}><input type="checkbox" checked={layers[id]} onChange={e=>{const value=e.currentTarget.checked;setLayers(old=>({...old,[id]:value}));}}/><span><Check size={11}/></span>{label}</label>)}</div></details>}
        <div className="control-block bottom-set"><label className="check"><input type="checkbox" checked={marks} onChange={e=>setMarks(e.currentTarget.checked)}/><span><Check size={11}/></span>部件标注</label></div>
      </aside>
    </main>
  </div>;
}
createRoot(document.getElementById('root')!).render(<App/>);
