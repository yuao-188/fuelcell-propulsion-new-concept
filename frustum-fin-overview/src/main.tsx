import { createRoot } from 'react-dom/client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Aperture, ArrowDownToLine, ArrowUpFromLine, Box, Check, Layers3, Move3D, PanelsTopLeft, RotateCcw, SlidersHorizontal, FoldVertical } from 'lucide-react';
import Viewer, { type Mode, type Layers, type Pose, type CoolingMode } from './Viewer';
import { STAGES } from './stacks';
import './styles.css';

const views = [
  { id: 'all', title: '整机总览', icon: Box },
  { id: 'preheat', title: '一级进气', icon: Aperture },
  { id: 'cell', title: '单电池翅片', icon: Layers3 },
  { id: 'pair', title: '两级电堆', icon: PanelsTopLeft },
  { id: 'alloy', title: '记忆合金翅片', icon: FoldVertical }
] as const;
const captions: Record<Mode, string> = {
  all: '五级凸台电堆', preheat: '电机换热与一级进气罩', cell: '单电池与活动翅片', pair: '一级与二级电堆剖面', alloy:'极板外侧的折叠式记忆合金翅片'
};
const layerNames: [keyof Layers, string][] = [
  ['nacelle', '前端短机匣'], ['compressorCase','压气机锥壳与固定翅片'],
  ['firstHood','一级进气导流罩'], ['cooling','电机冷却管路与换热器'],
  ['stacks','电堆与活动翅片'], ['hood','固定进气罩与内导流罩'], ['pipes','中央管路']
];
const initialLayers: Layers = {nacelle:true, compressorCase:true, stacks:true, hood:true, pipes:true, firstHood:true, cooling:true};
function fromHash(): Mode {
  const value = location.hash.slice(1);
  return views.find(v=>v.id===value)?.id ?? 'all';
}

function App() {
  const [mode,setMode] = useState<Mode>(fromHash);
  const [travel,setTravel] = useState(0);
  const [fold,setFold] = useState(0);
  const [coolingMode,setCoolingMode] = useState<CoolingMode>('ground');
  const travelFrame = useRef<number | null>(null);
  const [sections,setSections] = useState({all:false,cell:false,pair:true,preheat:true,alloy:false});
  const section=sections[mode];
  const [layers,setLayers] = useState<Layers>(initialLayers);
  const [pose,setPose] = useState<Pose>('perspective');
  const [reset,setReset] = useState(0);
  const hasMotor = mode==='preheat'||mode==='all';
  const isAlloy = mode==='alloy';
  const value = isAlloy ? fold : travel;
  const setValue = isAlloy ? setFold : setTravel;
  function stopTravel() {
    if (travelFrame.current !== null) cancelAnimationFrame(travelFrame.current);
    travelFrame.current = null;
  }
  function moveFin(target: number) {
    stopTravel();
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    if ((mode !== 'cell' && !isAlloy) || motion.matches || value === target) {
      setValue(target);
      return;
    }
    const start = performance.now();
    const duration = (isAlloy ? 2400 : 1800) * Math.abs(target - value);
    function advance(now: number) {
      const progress = Math.max(0, (now - start) / duration);
      if (progress >= 1 || motion.matches) {
        travelFrame.current = null;
        setValue(target);
        return;
      }
      setValue(value + (target - value) * progress);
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
  const percent = Math.round(value*100);
  const extension = Number((travel * STAGES[0].finTravel).toFixed(1));
  return <div className="app">
    <header className="topbar">
      <div className="identity"><div className="brand"><Aperture size={25} strokeWidth={1.6}/></div><h1>氢能燃料电池发动机</h1></div>
      <span className="variant"><i/>五级活动翅片</span>
    </header>
    <nav className="view-tabs" aria-label="模型视图">
      {views.map(({id,title,icon:Icon})=><button key={id} aria-pressed={mode===id} onClick={()=>selectView(id)}><Icon size={16}/>{title}</button>)}
    </nav>
    <main>
      <section className="stage" aria-label={captions[mode]}>
        <div className="stage-title"><span className="signal"/><strong>{captions[mode]}</strong></div>
        <Viewer mode={mode} travel={travel} fold={fold} section={section} layers={layers} pose={pose} reset={reset} coolingMode={coolingMode}/>
        <div className="view-tools"><div className="cam-tools" aria-label="视角">{([['perspective','轴测'],['side','侧视'],['end','端视']] as const).map(([id,label])=><button key={id} aria-pressed={pose===id} onClick={()=>{setPose(id);setReset(n=>n+1);}}>{label}</button>)}{hasMotor&&<button aria-pressed={pose==='cooler'} onClick={()=>{setPose('cooler');setSections(old=>({...old,[mode]:true}));setLayers(old=>({...old,cooling:true}));setReset(n=>n+1);}}>换热器近景</button>}<span/><button aria-label="复位视角" title="复位视角" onClick={()=>{setPose('perspective');setReset(n=>n+1);}}><RotateCcw size={14}/></button></div>
        <span className="orbit-hint"><Move3D size={14}/>拖动旋转 · 滚轮缩放</span></div>
      </section>
      <aside>
        <div className="panel-title"><SlidersHorizontal size={17}/><h2>观察设置</h2></div>
        {hasMotor&&<section className="control-block"><h3>电机换热工况</h3>
          <div className="seg">{(['ground','altitude'] as const).map(env=><button key={env} aria-pressed={coolingMode===env} onClick={()=>setCoolingMode(env)}>{env==='ground'?'地面':'高空'}</button>)}</div>
          <p className="mode-note">{coolingMode==='ground'?'蝶阀开启，冷却液在换热器内向液氢放热。':'蝶阀关闭，电机主要通过肋片向一级电堆的进气放热。'}</p>
        </section>}
        <section className="control-block">
          <div className="section-title"><h3>{isAlloy?'展开程度':'活动翅片行程'}</h3><output htmlFor="travel">{isAlloy?percent:extension}<small>{isAlloy?' %':' mm'}</small></output></div>
          <input id="travel" type="range" aria-label={isAlloy?'展开程度':'活动翅片行程'} aria-valuetext={isAlloy?`展开 ${percent}%`:`伸出 ${extension} 毫米`} min="0" max="100" step="1" value={percent} style={{'--progress':percent+'%'} as CSSProperties} onPointerDown={stopTravel} onChange={e=>{stopTravel();setValue(e.currentTarget.valueAsNumber/100);}}/>
          <div className="ends"><button aria-pressed={value===0} onClick={()=>moveFin(0)}><ArrowDownToLine size={13}/>{isAlloy?'折叠收拢':'收回翅片'}</button><button aria-pressed={value===1} onClick={()=>moveFin(1)}><ArrowUpFromLine size={13}/>{isAlloy?'遇冷展开':'展开翅片'}</button></div>
        </section>
        {mode!=='cell'&&!isAlloy&&<section className="control-block"><h3>剖切方式</h3><div className="seg">{[true,false].map(val=><button key={String(val)} aria-pressed={section===val} onClick={()=>setSections(old=>({...old,[mode]:val}))}>{val?'轴向半剖':'完整外观'}</button>)}</div></section>}
        {(mode==='all'||mode==='preheat')&&<details className="control-block layer-block"><summary>部件显隐</summary><div>{layerNames.map(([id,label])=><label className="check" key={id}><input type="checkbox" checked={layers[id]} onChange={e=>{const value=e.currentTarget.checked;setLayers(old=>({...old,[id]:value}));}}/><span><Check size={11}/></span>{label}</label>)}</div></details>}
      </aside>
    </main>
  </div>;
}
createRoot(document.getElementById('root')!).render(<App/>);
