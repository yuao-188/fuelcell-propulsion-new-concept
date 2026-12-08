import { createRoot } from 'react-dom/client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Aperture, ArrowDownToLine, ArrowUpFromLine, Box, Check, Layers3, Move3D, Pause, Play, RotateCcw, SlidersHorizontal, Wind } from 'lucide-react';
import Viewer, { type Mode, type Layers, type Pose } from './Viewer';
import { STAGES } from './stacks';
import './styles.css';

const views = [
  { id: 'all', title: '整机总览', icon: Box },
  { id: 'preheat', title: '一级进气', icon: Aperture },
  { id: 'cell', title: '单电池翅片', icon: Layers3 },
  { id: 'pair', title: '两级换热气流', icon: Wind }
] as const;
const captions: Record<Mode, string> = {
  all: '五级凸台电堆', preheat: '电机散热翅片、压气机与一级入口', cell: '单电池翅片与感温弹簧', pair: '一级电堆 → 二级冷却入口'
};
const layerNames: [keyof Layers, string][] = [
  ['nacelle', '前端短机匣'], ['compressorCase','压气机锥壳与固定翅片'],
  ['stacks','电堆与活动翅片'], ['hood','固定进气罩与内导流罩'], ['pipes','中央管路']
];
const initialLayers: Layers = {nacelle:true, compressorCase:true, stacks:true, hood:true, pipes:true};
function fromHash(): Mode {
  const value = location.hash.slice(1);
  return views.find(v=>v.id===value)?.id ?? 'all';
}

function App() {
  const [mode,setMode] = useState<Mode>(fromHash);
  const [travel,setTravel] = useState(0);
  const travelFrame = useRef<number | null>(null);
  const [sections,setSections] = useState({all:false,cell:false,pair:true,preheat:true});
  const section=sections[mode];
  const [layers,setLayers] = useState<Layers>(initialLayers);
  const [playing,setPlaying] = useState(true);
  const [pose,setPose] = useState<Pose>('perspective');
  const [reset,setReset] = useState(0);
  const animates = mode==='preheat'||mode==='pair';
  function stopTravel() {
    if (travelFrame.current !== null) cancelAnimationFrame(travelFrame.current);
    travelFrame.current = null;
  }
  function moveFin(target: number) {
    stopTravel();
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mode !== 'cell' || motion.matches || travel === target) {
      setTravel(target);
      return;
    }
    const start = performance.now();
    const duration = 1800 * Math.abs(target - travel);
    function advance(now: number) {
      const progress = Math.max(0, (now - start) / duration);
      if (progress >= 1 || motion.matches) {
        travelFrame.current = null;
        setTravel(target);
        return;
      }
      setTravel(travel + (target - travel) * progress);
      travelFrame.current = requestAnimationFrame(advance);
    }
    travelFrame.current = requestAnimationFrame(advance);
  }
  useEffect(()=>{
    const update = () => { stopTravel(); setMode(fromHash()); setPose('perspective'); setReset(n=>n+1); };
    window.addEventListener('hashchange',update);
    return ()=>{stopTravel(); window.removeEventListener('hashchange',update);};
  },[]);
  function selectView(next:Mode) {
    if(location.hash==='#'+next){ setPose('perspective');setReset(n=>n+1); }
    else location.hash=next;
  }
  const percent = Math.round(travel*100);
  const extension = Number((travel * STAGES[0].finTravel).toFixed(1));
  return <div className="app">
    <header className="topbar">
      <div className="identity"><div className="brand"><Aperture size={25} strokeWidth={1.6}/></div><h1>氢能燃料电池发动机</h1></div>
      <span className="variant"><i/>被动温控翅片</span>
    </header>
    <nav className="view-tabs" aria-label="模型视图">
      {views.map(({id,title,icon:Icon})=><button key={id} aria-pressed={mode===id} onClick={()=>selectView(id)}><Icon size={16}/>{title}</button>)}
    </nav>
    <main>
      <section className="stage" aria-label={captions[mode]}>
        <div className="stage-title"><span className="signal"/><strong>{captions[mode]}</strong></div>
        <Viewer mode={mode} travel={travel} section={section} layers={layers} pose={pose} reset={reset} playing={playing}/>
        <div className="view-tools"><div className="cam-tools" aria-label="视角">{([['perspective','轴测'],['side','侧视'],['end','端视']] as const).map(([id,label])=><button key={id} aria-pressed={pose===id} onClick={()=>{setPose(id);setReset(n=>n+1);}}>{label}</button>)}{mode==='cell'&&<button aria-pressed={pose==='mechanism'} onClick={()=>{setPose('mechanism');setReset(n=>n+1);}}>机构近景</button>}<span/><button aria-label="复位视角" title="复位视角" onClick={()=>{setPose('perspective');setReset(n=>n+1);}}><RotateCcw size={14}/></button></div>
        <span className="orbit-hint"><Move3D size={14}/>拖动旋转 · 滚轮缩放</span></div>
      </section>
      <aside>
        <div className="panel-title"><SlidersHorizontal size={17}/><h2>观察设置</h2></div>
        <section className="control-block">
          <div className="section-title"><h3>活动翅片行程</h3><output htmlFor="travel">{extension}<small> mm</small></output></div>
          <input id="travel" type="range" aria-label="活动翅片行程" aria-valuetext={`${percent}%，伸出 ${extension} 毫米`} min="0" max="100" step="1" value={percent} style={{'--progress':percent+'%'} as CSSProperties} onPointerDown={stopTravel} onChange={e=>{stopTravel();setTravel(e.currentTarget.valueAsNumber/100);}}/>
          <div className="ends"><button aria-pressed={travel===0} onClick={()=>moveFin(0)}><ArrowDownToLine size={13}/>降温收回</button><button aria-pressed={travel===1} onClick={()=>moveFin(1)}><ArrowUpFromLine size={13}/>升温展开</button></div>
        </section>
        {mode!=='cell'&&<section className="control-block"><h3>剖切方式</h3><div className="seg">{[true,false].map(val=><button key={String(val)} aria-pressed={section===val} onClick={()=>setSections(old=>({...old,[mode]:val}))}>{val?'轴向半剖':'完整外观'}</button>)}</div></section>}
        {animates&&<section className="control-block"><div className="section-title"><h3>气流路径</h3><button className="play" aria-label={playing?'暂停气流':'播放气流'} onClick={()=>setPlaying(!playing)}>{playing?<Pause size={13}/>:<Play size={13}/>} {playing?'暂停':'播放'}</button></div><ul className="legend"><li><i className="cold"/>外侧冷却来流</li><li><i className="hot"/>{mode==='pair'?'受热气流进入二级冷却通道':'受热气流进入一级冷却通道'}</li>{mode==='pair'&&<li><i className="exhaust"/>一级堆内排气进入中心导流道</li>}</ul></section>}
        {(mode==='all'||mode==='preheat')&&<details className="control-block layer-block"><summary>部件显隐</summary><div>{layerNames.map(([id,label])=><label className="check" key={id}><input type="checkbox" checked={layers[id]} onChange={e=>{const value=e.currentTarget.checked;setLayers(old=>({...old,[id]:value}));}}/><span><Check size={11}/></span>{label}</label>)}</div></details>}
      </aside>
    </main>
  </div>;
}
createRoot(document.getElementById('root')!).render(<App/>);
