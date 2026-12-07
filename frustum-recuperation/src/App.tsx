import { useState, type CSSProperties } from 'react';
import { Activity, Box, Flame, Layers, LineChart, MousePointer2, RotateCcw, SlidersHorizontal, Wind } from 'lucide-react';
import ModelViewport, { type CameraView, type IntakePose } from './ModelViewport';
import TemperatureComparisonModal from './TemperatureComparisonModal';
import { OPERATING_CASES, type OperatingModeId } from './thermalData';
import './styles.css';

type VisibilityKey =
  | 'thermalFlow'
  | 'stage0Recuperator'
  | 'reactionRecuperator'
  | 'recuperationPiping'
  | 'recuperationValves'
  | 'interstageMixer'
  | 'tailNozzle'
  | 'outerShell'
  | 'frontMount'
  | 'supportFrame'
  | 'variableIntake'
  | 'interstageGuide'
  | 'intake'
  | 'intakeInner'
  | 'compressorCase'
  | 'stacks'
  | 'air'
  | 'hydrogen'
  | 'return'
  | 'cathodeWater'
  | 'anodeSeparator'
  | 'motorHeatRecovery'
  | 'wiring';

type Visibility = Record<VisibilityKey, boolean>;
const defaultHighAltIntake: IntakePose = { opening: 0.28, pitchDeg: 0, yawDeg: 0 };

const initialVisibility: Visibility = {
  thermalFlow: true,
  stage0Recuperator: true,
  reactionRecuperator: true,
  recuperationPiping: true,
  recuperationValves: true,
  interstageMixer: true,
  tailNozzle: true,
  outerShell: true,
  frontMount: true,
  supportFrame: true,
  variableIntake: true,
  interstageGuide: true,
  intake: true,
  intakeInner: true,
  compressorCase: true,
  stacks: true,
  air: true,
  hydrogen: true,
  return: true,
  cathodeWater: true,
  anodeSeparator: true,
  motorHeatRecovery: true,
  wiring: true,
};

function IntakeControl({ stage, pose, defaultPose, onChange, onInspect }: {
  stage: 2 | 3 | 4;
  pose: IntakePose;
  defaultPose: IntakePose;
  onChange: (pose: IntakePose) => void;
  onInspect: () => void;
}) {
  const name = stage === 2 ? '二级进气罩' : stage === 3 ? '三级进气罩' : '四级进气罩';
  const sliders: { key: keyof IntakePose; label: string; value: number; min: number; max: number; step: number; unit: string }[] = [
    { key: 'opening', label: '开度', value: Math.round(pose.opening * 100), min: 0, max: 100, step: 1, unit: '%' },
    { key: 'pitchDeg', label: '上下偏转', value: pose.pitchDeg, min: -5, max: 5, step: 0.25, unit: '°' },
    { key: 'yawDeg', label: '左右偏转', value: pose.yawDeg, min: -5, max: 5, step: 0.25, unit: '°' },
  ];
  return (
    <div className="intake-control" data-stage={stage}>
      <div className="intake-control-heading">
        <button type="button" className="intake-inspect" onClick={onInspect} aria-label={`查看${name}`}>{name}</button>
        <button type="button" className="intake-reset" onClick={() => onChange({ ...defaultPose })} aria-label={`复位${name}`}>
          <RotateCcw size={12} /><span>按工况复位</span>
        </button>
      </div>
      {sliders.map(slider => {
        const id = `intake-${stage}-${slider.key}`;
        const progress = ((slider.value - slider.min) / (slider.max - slider.min)) * 100;
        const text = slider.key === 'opening' ? String(slider.value) : `${slider.value > 0 ? '+' : ''}${slider.value}`;
        return (
          <div className="intake-slider-row" key={slider.key}>
            <div className="depth-heading"><label htmlFor={id}>{slider.label}</label><output htmlFor={id}>{text}<span>{slider.unit}</span></output></div>
            <input id={id} className="depth-slider" type="range" min={slider.min} max={slider.max} step={slider.step}
              aria-label={`${name}${slider.label}`} aria-valuetext={`${text}${slider.unit}`} value={slider.value}
              style={{ '--section-progress': `${progress}%` } as CSSProperties}
              onChange={event => onChange({ ...pose, [slider.key]: Number(event.currentTarget.value) / (slider.key === 'opening' ? 100 : 1) })} />
          </div>
        );
      })}
    </div>
  );
}

function LayerToggle({ label, detail, color, checked, onChange }: {
  label: string;
  detail?: string;
  color: string;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <button
      className={`layer-toggle${checked ? ' is-visible' : ''}`}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={`${label}显示`}
      onClick={onChange}
    >
      <span className={`layer-swatch ${color}`} aria-hidden="true" />
      <span className="layer-copy">
        <span className="layer-label">{label}</span>
        {detail && <span className="layer-detail">{detail}</span>}
      </span>
      <span className="toggle-track" aria-hidden="true"><span /></span>
    </button>
  );
}

export default function App() {
  const [viewMode, setViewMode] = useState<'complete' | 'cutaway'>('cutaway');
  const [sectionDepth, setSectionDepth] = useState(50);
  const [cameraView, setCameraView] = useState<CameraView>('perspective');
  const [compressorView, setCompressorView] = useState<'passage' | 'rotors'>('passage');
  const [operatingMode, setOperatingMode] = useState<OperatingModeId>('6000m_a2_full');
  const [showTempModal, setShowTempModal] = useState(false);
  const [visibility, setVisibility] = useState<Visibility>(initialVisibility);
  const [intake2, setIntake2] = useState<IntakePose>({ ...defaultHighAltIntake });
  const [intake3, setIntake3] = useState<IntakePose>({ ...defaultHighAltIntake });
  const [intake4, setIntake4] = useState<IntakePose>({ ...defaultHighAltIntake });
  const [resetKey, setResetKey] = useState(0);

  const activeCase = OPERATING_CASES[operatingMode];
  const modeDefaultPose: IntakePose = { opening: activeCase.cowlDefaultOpening, pitchDeg: 0, yawDeg: 0 };

  const selectOperatingMode = (mode: OperatingModeId) => {
    setOperatingMode(mode);
    const nextOpening = OPERATING_CASES[mode].cowlDefaultOpening;
    setIntake2(cur => ({ ...cur, opening: nextOpening }));
    setIntake3(cur => ({ ...cur, opening: nextOpening }));
    setIntake4(cur => ({ ...cur, opening: nextOpening }));
  };

  const toggleLayer = (layer: VisibilityKey) => {
    setVisibility(current => ({ ...current, [layer]: !current[layer] }));
  };

  const resetView = () => {
    setCameraView('perspective');
    setResetKey(current => current + 1);
  };

  const selectCamera = (view: CameraView) => {
    setCameraView(view);
    if (view === 'cells' || view === 'water') {
      setViewMode('cutaway');
      setSectionDepth(view === 'cells' ? 45 : 37);
    }
    if (view === 'compressor') {
      setViewMode('cutaway');
      setSectionDepth(50);
      setCompressorView('passage');
    }
    if (view === 'stage0Hx' || view === 'reactionHx' || view === 'interstageMix') {
      setViewMode('cutaway');
      setSectionDepth(50);
      setVisibility(cur => ({
        ...cur,
        stage0Recuperator: true,
        reactionRecuperator: true,
        recuperationPiping: true,
        recuperationValves: true,
        interstageMixer: true,
      }));
    }
    if (view === 'intake2' || view === 'intake3' || view === 'intake4') {
      setViewMode('complete');
      setVisibility(current => ({ ...current, variableIntake: true }));
    }
    if (view === 'stage1Pipes') {
      setVisibility(current => ({ ...current, stacks: true, air: true, hydrogen: true, return: true, cathodeWater: true, reactionRecuperator: true }));
    }
    setResetKey(current => current + 1);
  };

  const captionMap: Partial<Record<CameraView, string>> = {
    compressor: '离心式压气机 (压比 2.44)',
    stage0Hx: '第0级类31F环形螺旋盘管回热器 (方案 A2)',
    reactionHx: '闭式阴极反应气31F螺旋盘管双向调温器 + 三通阀 Vr',
    interstageMix: '级间暖风留用分流滑阀 Vs + 12瓣波瓣静态掺混腔',
    intake2: '二级可变进气罩',
    intake3: '三级可变进气罩',
    intake4: '四级可变进气罩',
    stage1Pipes: '一级电堆与闭式管路',
    cells: '凸台 / 叠层',
  };

  return (
    <div className="design-app">
      <header className="site-header">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true"><Box size={24} strokeWidth={1.5} /></div>
          <div>
            <div className="brand-kicker">40 kW · 6000m (-24°C) · 压比 2.44 · 闭式氢燃料电池航空推进</div>
            <h1>氢能燃料电池发动机 · A2类31F盘管废热回热构型</h1>
          </div>
        </div>
        <div className="header-actions">
          <button type="button" className="temp-compare-trigger" onClick={() => setShowTempModal(true)}>
            <LineChart size={15} strokeWidth={1.9} />
            <span>四级进出口温度对比图（无循环 vs A2回热）</span>
          </button>
          <div className="header-note"><span aria-hidden="true" />凸台电堆 · 双模态阀控回热版</div>
        </div>
      </header>

      <main className="design-workspace">
        <section className="viewer-card" aria-label="推进构型三维模型">
          <div className="viewer-heading">
            <div className="viewer-caption">
              <span className="caption-dot" />
              {captionMap[cameraView] ?? '40 kW 凸台电堆 · A2类31F盘管回热方案'}
            </div>
            <div className="viewer-mode">
              {cameraView === 'stage1Pipes' ? '电堆半剖 · 管路完整' : cameraView === 'compressor' && compressorView === 'rotors' ? '叶轮与静叶' : viewMode === 'cutaway' ? '剖切视图' : '完整视图'}
            </div>
          </div>

          {/* Live HUD Thermal Telemetry Strip */}
          <div className={`thermal-hud ${activeCase.id === '6000m_no_cycle' ? 'is-cold-warning' : 'is-optimal'}`} aria-label="当前工况关键热流状态">
            <div className="hud-item">
              <span>当前模态</span>
              <strong>{activeCase.shortName}</strong>
            </div>
            <div className="hud-item">
              <span>1~4级冷却入/出堆</span>
              <strong>{activeCase.stages[0].coolInC}°C → {activeCase.stages[0].coolOutC}°C</strong>
            </div>
            <div className="hud-item">
              <span>闭式反应气入堆</span>
              <strong>{activeCase.stages[0].reactInC}°C</strong>
            </div>
            <div className="hud-item">
              <span>四级电堆均温</span>
              <strong>{activeCase.stages.map(s => s.stackAvgC).join(' / ')}°C</strong>
            </div>
            <div className="hud-item">
              <span>阀 V0 / Vs留用 / 进气罩</span>
              <strong>{activeCase.v0OpeningPct}% / {activeCase.vsRetainPct}% / {Math.round(activeCase.cowlDefaultOpening * 100)}%</strong>
            </div>
            <div className="hud-item">
              <span>综合有效能效</span>
              <strong>{activeCase.systemEffPct}%</strong>
            </div>
          </div>

          <div className="viewer-scene">
            <ModelViewport
              viewMode={viewMode}
              sectionDepth={sectionDepth}
              cameraView={cameraView}
              compressorView={compressorView}
              operatingMode={operatingMode}
              showThermalFlow={visibility.thermalFlow}
              showStage0Recuperator={visibility.stage0Recuperator}
              showReactionRecuperator={visibility.reactionRecuperator}
              showRecuperationPiping={visibility.recuperationPiping}
              showRecuperationValves={visibility.recuperationValves}
              showInterstageMixer={visibility.interstageMixer}
              showTailNozzle={visibility.tailNozzle}
              showOuterShell={visibility.outerShell}
              showFrontMount={visibility.frontMount}
              showSupportFrame={visibility.supportFrame}
              showVariableIntake={visibility.variableIntake}
              showInterstageGuide={visibility.interstageGuide}
              showIntake={visibility.intake}
              showIntakeInner={visibility.intakeInner}
              showCompressorCase={visibility.compressorCase}
              showStacks={visibility.stacks}
              showAir={visibility.air}
              showHydrogen={visibility.hydrogen}
              showReturn={visibility.return}
              showCathodeWater={visibility.cathodeWater}
              showAnodeSeparator={visibility.anodeSeparator}
              showMotorHeatRecovery={visibility.motorHeatRecovery}
              showWiring={visibility.wiring}
              intake2={intake2}
              intake3={intake3}
              intake4={intake4}
              resetKey={resetKey}
            />
            {cameraView === 'compressor' && (
              <div className="compressor-inspector">
                <div className="compressor-modes" role="group" aria-label="压气机细节">
                  <button type="button" className={compressorView === 'passage' ? 'is-active' : ''}
                    aria-pressed={compressorView === 'passage'} onClick={() => { setCompressorView('passage'); setViewMode('cutaway'); setSectionDepth(50); }}>流道剖面</button>
                  <button type="button" className={compressorView === 'rotors' ? 'is-active' : ''}
                    aria-pressed={compressorView === 'rotors'} onClick={() => setCompressorView('rotors')}>叶轮与静叶</button>
                </div>
              </div>
            )}
          </div>

          <div className="viewer-bottom">
            <div className="viewer-controls">
              <div className="camera-toolbar" role="toolbar" aria-label="模型视角">
                <button type="button" className={cameraView === 'perspective' ? 'is-active' : ''}
                  aria-pressed={cameraView === 'perspective'} onClick={() => selectCamera('perspective')}>立体</button>
                <button type="button" className={cameraView === 'side' ? 'is-active' : ''}
                  aria-pressed={cameraView === 'side'} onClick={() => selectCamera('side')}>侧视</button>
                <button type="button" className={cameraView === 'front' ? 'is-active' : ''}
                  aria-pressed={cameraView === 'front'} onClick={() => selectCamera('front')}>正视</button>
                <span className="toolbar-divider" aria-hidden="true" />
                <button className="reset-button" type="button" onClick={resetView} aria-label="复位视角">
                  <RotateCcw size={15} strokeWidth={1.7} /><span>复位</span>
                </button>
              </div>
              <div className="detail-toolbar" role="group" aria-label="局部查看">
                <span className="detail-toolbar-label">局部查看</span>
                <button type="button" className={`is-highlight ${cameraView === 'stage0Hx' ? 'is-active' : ''}`}
                  aria-pressed={cameraView === 'stage0Hx'} onClick={() => selectCamera('stage0Hx')}>第0级31F盘管</button>
                <button type="button" className={`is-highlight ${cameraView === 'reactionHx' ? 'is-active' : ''}`}
                  aria-pressed={cameraView === 'reactionHx'} onClick={() => selectCamera('reactionHx')}>反应气调温器</button>
                <button type="button" className={`is-highlight ${cameraView === 'interstageMix' ? 'is-active' : ''}`}
                  aria-pressed={cameraView === 'interstageMix'} onClick={() => selectCamera('interstageMix')}>级间波瓣掺混</button>
                <button type="button" className={cameraView === 'fan' ? 'is-active' : ''}
                  aria-pressed={cameraView === 'fan'} onClick={() => selectCamera('fan')}>风扇</button>
                <button type="button" className={cameraView === 'machinery' ? 'is-active' : ''}
                  aria-pressed={cameraView === 'machinery'} onClick={() => selectCamera('machinery')}>前端总成</button>
                <button type="button" className={cameraView === 'compressor' ? 'is-active' : ''}
                  aria-pressed={cameraView === 'compressor'} onClick={() => selectCamera('compressor')}>压气机通道</button>
                <button type="button" className={cameraView === 'intake2' ? 'is-active' : ''}
                  aria-pressed={cameraView === 'intake2'} onClick={() => selectCamera('intake2')}>二级进气罩</button>
                <button type="button" className={cameraView === 'intake3' ? 'is-active' : ''}
                  aria-pressed={cameraView === 'intake3'} onClick={() => selectCamera('intake3')}>三级进气罩</button>
                <button type="button" className={cameraView === 'intake4' ? 'is-active' : ''}
                  aria-pressed={cameraView === 'intake4'} onClick={() => selectCamera('intake4')}>四级进气罩</button>
                <button type="button" className={cameraView === 'stacks' ? 'is-active' : ''}
                  aria-pressed={cameraView === 'stacks'} onClick={() => selectCamera('stacks')}>电堆与尾喷</button>
                <button type="button" className={cameraView === 'stage1Pipes' ? 'is-active' : ''}
                  aria-pressed={cameraView === 'stage1Pipes'} onClick={() => selectCamera('stage1Pipes')}>一级电堆与管路</button>
                <button type="button" className={cameraView === 'cells' ? 'is-active' : ''}
                  aria-pressed={cameraView === 'cells'} onClick={() => selectCamera('cells')}>凸台 / 叠层</button>
                <button type="button" className={cameraView === 'water' ? 'is-active' : ''}
                  aria-pressed={cameraView === 'water'} onClick={() => selectCamera('water')}>水管理</button>
              </div>
            </div>
            <div className="viewer-hint"><MousePointer2 size={13} />拖动旋转 · 缩放查看</div>
          </div>
        </section>

        <aside className="control-panel" aria-label="模型显示与双模态控制">
          <div className="panel-heading">
            <SlidersHorizontal size={17} strokeWidth={1.7} />
            <h2>双模态热控与显示</h2>
          </div>

          <section className="control-section mode-switch-section" aria-labelledby="op-mode-label">
            <h3 id="op-mode-label">
              <span>飞行与废热循环模态</span>
              <span className="section-note">联动阀门与进气罩</span>
            </h3>
            <div className="op-mode-grid" role="radiogroup" aria-label="飞行与废热循环模态选择">
              {(['6000m_a2_full', '6000m_a2_cruise', 'ground_standard', '6000m_no_cycle'] as OperatingModeId[]).map(id => {
                const item = OPERATING_CASES[id];
                const active = operatingMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`op-mode-btn ${active ? 'is-active' : ''} ${id === '6000m_no_cycle' ? 'is-baseline' : ''}`}
                    onClick={() => selectOperatingMode(id)}
                  >
                    <div className="op-mode-title">
                      {id === 'ground_standard' ? <Wind size={13} /> : id === '6000m_no_cycle' ? <Activity size={13} /> : <Flame size={13} />}
                      <span>{item.shortName}</span>
                    </div>
                    <div className="op-mode-meta">{item.badge}</div>
                  </button>
                );
              })}
            </div>
            <div className="op-mode-summary">
              <div><span>第0级A2盘管功率</span><strong>{activeCase.hx0PowerKW.toFixed(2)} kW</strong></div>
              <div><span>反应气31F盘管</span><strong>{activeCase.hxReactMode}</strong></div>
              <div><span>净外涵吸冷风量</span><strong>{activeCase.freshAirTotalKgS} kg/s</strong></div>
            </div>
            <button type="button" className="open-chart-btn" onClick={() => setShowTempModal(true)}>
              <LineChart size={14} />
              <span>查看“无循环 vs A2回热”四级温度对比图</span>
            </button>
          </section>

          {cameraView !== 'stage1Pipes' && (
            <section className="control-section view-section" aria-labelledby="view-label">
              <h3 id="view-label">观察方式</h3>
              <div className="mode-selector" role="group" aria-label="模型剖切方式">
                <button type="button" className={viewMode === 'complete' ? 'is-active' : ''}
                  aria-pressed={viewMode === 'complete'} onClick={() => setViewMode('complete')}>
                  <Box size={16} strokeWidth={1.6} />完整
                </button>
                <button type="button" className={viewMode === 'cutaway' ? 'is-active' : ''}
                  aria-pressed={viewMode === 'cutaway'} onClick={() => setViewMode('cutaway')}>
                  <Layers size={16} strokeWidth={1.6} />剖切
                </button>
              </div>
              {viewMode === 'cutaway' && !(cameraView === 'compressor' && compressorView === 'rotors') && (
                <div className="depth-control">
                  <div className="depth-heading">
                    <label htmlFor="section-depth">剖切深度</label>
                    <output htmlFor="section-depth">{sectionDepth}<span>%</span></output>
                  </div>
                  <input
                    id="section-depth"
                    className="depth-slider"
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={sectionDepth}
                    aria-valuetext={`${sectionDepth}% 剖切深度`}
                    style={{ '--section-progress': `${sectionDepth}%` } as CSSProperties}
                    onChange={event => setSectionDepth(Number(event.currentTarget.value))}
                  />
                  <div className="depth-limits">
                    <span>完整保留</span><span>全剖开</span>
                  </div>
                  <div className="depth-presets" role="group" aria-label="常用剖切深度">
                    {[25, 50, 75].map(depth => (
                      <button key={depth} type="button" className={sectionDepth === depth ? 'is-active' : ''}
                        aria-pressed={sectionDepth === depth} onClick={() => setSectionDepth(depth)}>
                        {depth}%
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          <section className="control-section recuperation-section" aria-labelledby="recup-label">
            <h3 id="recup-label">
              <span>新增 A2 废热回热与阀控系统</span>
              <span className="section-note">本轮改进核心</span>
            </h3>
            <div className="layer-list">
              <LayerToggle label="三维动态冷热流线" detail="-24°C冰蓝 → +25°C翠绿 → +52°C暖橙" color="swatch-flow" checked={visibility.thermalFlow} onChange={() => toggleLayer('thermalFlow')} />
              <LayerToggle label="第0级类31F环形盘管回热器" detail="蛇形换热管束 + 进出集气环 (16.8 kW)" color="swatch-copper" checked={visibility.stage0Recuperator} onChange={() => toggleLayer('stage0Recuperator')} />
              <LayerToggle label="闭式反应气31F螺旋调温器" detail="高压反应气回热/微中冷锁温 55~56°C" color="swatch-copper" checked={visibility.reactionRecuperator} onChange={() => toggleLayer('reactionRecuperator')} />
              <LayerToggle label="热冷却气回热采集母管" detail="60°/300°双路保温回流至第0级" color="swatch-hotpipe" checked={visibility.recuperationPiping} onChange={() => toggleLayer('recuperationPiping')} />
              <LayerToggle label="双模态调节阀组 (V0/Vr/Vs)" detail="前端蝶阀V0 + 三通阀Vr + 级间滑阀Vs1~3" color="swatch-valve" checked={visibility.recuperationValves} onChange={() => toggleLayer('recuperationValves')} />
              <LayerToggle label="级间12瓣波瓣静态掺混环" detail="64.5%上级暖风 + 35.5%进气罩冷风均温" color="swatch-inner" checked={visibility.interstageMixer} onChange={() => toggleLayer('interstageMixer')} />
              <LayerToggle label="尾部收敛混排增推喷管" detail="回收剩余反应废热膨胀气动推力" color="swatch-outer" checked={visibility.tailNozzle} onChange={() => toggleLayer('tailNozzle')} />
            </div>
          </section>

          <section className="control-section intake-section" aria-labelledby="intake-label">
            <h3 id="intake-label">可变进气罩（随模态自动调配）</h3>
            <div className="intake-control-grid">
              <IntakeControl stage={2} pose={intake2} defaultPose={modeDefaultPose} onChange={setIntake2} onInspect={() => selectCamera('intake2')} />
              <IntakeControl stage={3} pose={intake3} defaultPose={modeDefaultPose} onChange={setIntake3} onInspect={() => selectCamera('intake3')} />
              <IntakeControl stage={4} pose={intake4} defaultPose={modeDefaultPose} onChange={setIntake4} onInspect={() => selectCamera('intake4')} />
            </div>
          </section>

          <section className="control-section structure-section" aria-labelledby="structure-label">
            <h3 id="structure-label">原有结构部件</h3>
            <div className="layer-list">
              <LayerToggle label="前段外壳" color="swatch-outer" checked={visibility.outerShell} onChange={() => toggleLayer('outerShell')} />
              <LayerToggle label="前部动力安装节" color="swatch-inner" checked={visibility.frontMount} onChange={() => toggleLayer('frontMount')} />
              <LayerToggle label="电堆安装节" color="swatch-inner" checked={visibility.supportFrame} onChange={() => toggleLayer('supportFrame')} />
              <LayerToggle label="可变进气罩" color="swatch-variable" checked={visibility.variableIntake} onChange={() => toggleLayer('variableIntake')} />
              <LayerToggle label="级间分流导流罩" color="swatch-inner" checked={visibility.interstageGuide} onChange={() => toggleLayer('interstageGuide')} />
              <LayerToggle label="引气外筒" color="swatch-intake" checked={visibility.intake} onChange={() => toggleLayer('intake')} />
              <LayerToggle label="引气内筒" color="swatch-intake-inner" checked={visibility.intakeInner} onChange={() => toggleLayer('intakeInner')} />
              <LayerToggle label="黄色压气机外壳" color="swatch-compressor" checked={visibility.compressorCase} onChange={() => toggleLayer('compressorCase')} />
              <LayerToggle label="四级凸台电堆 (40 kW)" color="swatch-stack" checked={visibility.stacks} onChange={() => toggleLayer('stacks')} />
            </div>
          </section>

          <section className="control-section pipe-section" aria-labelledby="pipe-label">
            <h3 id="pipe-label">原有管路与电控系统</h3>
            <div className="layer-list">
              <LayerToggle label="闭式反应空气管路" color="swatch-air" checked={visibility.air} onChange={() => toggleLayer('air')} />
              <LayerToggle label="供氢管路" color="swatch-hydrogen" checked={visibility.hydrogen} onChange={() => toggleLayer('hydrogen')} />
              <LayerToggle label="回氢管路" color="swatch-return" checked={visibility.return} onChange={() => toggleLayer('return')} />
              <LayerToggle label="阴极尾气与排水" color="swatch-inner" checked={visibility.cathodeWater} onChange={() => toggleLayer('cathodeWater')} />
              <LayerToggle label="阳极气水分离器" color="swatch-return" checked={visibility.anodeSeparator} onChange={() => toggleLayer('anodeSeparator')} />
              <LayerToggle label="电机余热预热氢回路" color="swatch-coolant" checked={visibility.motorHeatRecovery} onChange={() => toggleLayer('motorHeatRecovery')} />
              <details className="heat-recovery-help">
                <summary>双余热协同机制（电堆废热 + 电机余热）</summary>
                <p><strong>1. 电堆冷却废热回用（A2主回路）：</strong>高空开启蝶阀 V0 与级间滑阀 Vs1~3，一部分 52°C 热冷却气进入第 0 级类 31F 蛇形盘管间壁加热第 1 级冷风（-24°C→+25°C），同时 2~4 级留用 64.5% 暖风与进气罩冷风在波瓣混合环均温至 25°C；中央反应气经螺旋盘管双向锁温在 55~56°C。</p>
                <p><strong>2. 电机液冷余热回路（青色辅回路）：</strong>继续吸收压气机驱动电机定子损耗热，在二级后预热器内隔壁预热低温气态氢。</p>
              </details>
              <LayerToggle label="电气线束" color="swatch-stack" checked={visibility.wiring} onChange={() => toggleLayer('wiring')} />
            </div>
          </section>
        </aside>
      </main>

      <TemperatureComparisonModal
        open={showTempModal}
        activeMode={operatingMode}
        onSelectMode={selectOperatingMode}
        onClose={() => setShowTempModal(false)}
      />
    </div>
  );
}
