import { X } from 'lucide-react';
import { OPERATING_CASES, type OperatingCase, type OperatingModeId } from './thermalData';

function StageProfileChart({ title, badge, data, accent }: {
  title: string;
  badge: string;
  data: OperatingCase;
  accent: 'cold' | 'warm';
}) {
  const W = 520, H = 295;
  const padL = 42, padR = 16, padT = 22, padB = 42;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const tMin = -30, tMax = 75;
  const yOf = (t: number) => padT + plotH - ((t - tMin) / (tMax - tMin)) * plotH;
  const xs = [0, 1, 2, 3, 4].map(i => padL + (i / 4) * plotW);
  const stageLabels = ['第0级\n进口/回热', '第1级\n凸台电堆', '第2级\n凸台电堆', '第3级\n凸台电堆', '第4级\n凸台电堆'];

  const coolInPts = [
    [xs[0], yOf(data.ambientC)],
    ...data.stages.map((s, idx) => [xs[idx + 1], yOf(s.coolInC)]),
  ];
  const coolOutPts = [
    [xs[0], yOf(data.recuperationActive ? data.stages[0].coolInC : data.ambientC)],
    ...data.stages.map((s, idx) => [xs[idx + 1], yOf(s.coolOutC)]),
  ];
  const reactPts = [
    [xs[0], yOf(data.compressorOutC)],
    ...data.stages.map((s, idx) => [xs[idx + 1], yOf(s.reactInC)]),
  ];
  const stackPts = [
    [xs[0], yOf(data.stages[0].reactInC)],
    ...data.stages.map((s, idx) => [xs[idx + 1], yOf(s.stackAvgC)]),
  ];

  const toPoly = (pts: number[][]) => pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

  return (
    <div className={`temp-chart-panel is-${accent}`}>
      <div className="temp-chart-header">
        <div>
          <h4>{title}</h4>
          <p>{data.subtitle}</p>
        </div>
        <span className="temp-chart-badge">{badge}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="temp-chart-svg" role="img" aria-label={title}>
        {/* Target bands */}
        <rect x={padL} y={yOf(68)} width={plotW} height={yOf(55) - yOf(68)} fill="#dcfce7" opacity="0.65" />
        <text x={padL + plotW - 4} y={yOf(68) + 11} textAnchor="end" fontSize="9.5" fill="#15803d">电堆最佳温度窗口 (55~68°C)</text>
        <rect x={padL} y={yOf(30)} width={plotW} height={yOf(20) - yOf(30)} fill="#e0f2fe" opacity="0.65" />
        <text x={padL + plotW - 4} y={yOf(30) + 11} textAnchor="end" fontSize="9.5" fill="#0369a1">冷却进气理想带 (20~30°C)</text>

        {[-30, -10, 0, 20, 40, 60].map(t => (
          <g key={t}>
            <line x1={padL} y1={yOf(t)} x2={padL + plotW} y2={yOf(t)}
              stroke={t === 0 ? '#94a3b8' : '#e2e8f0'} strokeWidth={t === 0 ? 1.3 : 0.9}
              strokeDasharray={t === 0 ? '4 3' : undefined} />
            <text x={padL - 6} y={yOf(t) + 3.5} textAnchor="end" fontSize="10" fill="#64748b">{t}°</text>
          </g>
        ))}

        <polyline points={toPoly(coolInPts)} fill="none" stroke="#0284c7" strokeWidth="2.3" />
        <polyline points={toPoly(coolOutPts)} fill="none" stroke="#ea580c" strokeWidth="2.3" strokeDasharray="5 3" />
        <polyline points={toPoly(reactPts)} fill="none" stroke="#7c3aed" strokeWidth="2" strokeDasharray="3 3" />
        <polyline points={toPoly(stackPts)} fill="none" stroke="#dc2626" strokeWidth="2.8" />

        {data.stages.map((s, idx) => {
          const x = xs[idx + 1];
          return (
            <g key={s.stage}>
              <circle cx={x} cy={yOf(s.coolInC)} r="4.2" fill="#0284c7" stroke="#fff" strokeWidth="1.2" />
              <text x={x} y={yOf(s.coolInC) + 14} textAnchor="middle" fontSize="10" fontWeight="600" fill="#0369a1">{s.coolInC}°</text>

              <circle cx={x} cy={yOf(s.coolOutC)} r="4.2" fill="#ea580c" stroke="#fff" strokeWidth="1.2" />
              <text x={x} y={yOf(s.coolOutC) - 7} textAnchor="middle" fontSize="10" fontWeight="600" fill="#c2410c">{s.coolOutC}°</text>

              <circle cx={x} cy={yOf(s.stackAvgC)} r="4.8" fill="#dc2626" stroke="#fff" strokeWidth="1.3" />
              <text x={x} y={yOf(s.stackAvgC) - 8} textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#b91c1c">{s.stackAvgC}°</text>

              <rect x={x - 3.2} y={yOf(s.reactInC) - 3.2} width="6.4" height="6.4" rx="1.2" fill="#7c3aed" stroke="#fff" strokeWidth="1" />
            </g>
          );
        })}

        {stageLabels.map((lb, idx) => {
          const [l1, l2] = lb.split('\n');
          return (
            <g key={lb}>
              <text x={xs[idx]} y={H - 22} textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#1e293b">{l1}</text>
              <text x={xs[idx]} y={H - 8} textAnchor="middle" fontSize="9.5" fill="#64748b">{l2}</text>
            </g>
          );
        })}
      </svg>
      <div className="temp-chart-kpis">
        <div><span>电堆LHV效率</span><strong>{data.stackEffLhvPct}%</strong></div>
        <div><span>净捕获外界冷风</span><strong>{data.freshAirTotalKgS} kg/s</strong></div>
        <div><span>V0 / Vs留用率</span><strong>{data.v0OpeningPct}% / {data.vsRetainPct}%</strong></div>
        <div><span>系统综合能效</span><strong>{data.systemEffPct}%</strong></div>
      </div>
    </div>
  );
}

export default function TemperatureComparisonModal({
  open,
  activeMode,
  onSelectMode,
  onClose,
}: {
  open: boolean;
  activeMode: OperatingModeId;
  onSelectMode: (mode: OperatingModeId) => void;
  onClose: () => void;
}) {
  if (!open) return null;
  const noCycle = OPERATING_CASES['6000m_no_cycle'];
  const current = activeMode === '6000m_no_cycle' ? OPERATING_CASES['6000m_a2_full'] : OPERATING_CASES[activeMode];

  return (
    <div className="temp-modal-backdrop" role="dialog" aria-modal="true" aria-label="四级进出口温度对比图与热平衡核算表">
      <div className="temp-modal-card">
        <div className="temp-modal-top">
          <div>
            <h3>40 kW 闭式凸台燃料电池发动机 · 四级进出口温度对比与双模态热平衡</h3>
            <p>
              图例：<span className="legend-dot is-red" />电堆核心均温 ·
              <span className="legend-dot is-purple" />闭式阴极反应气入堆温度 ·
              <span className="legend-dot is-orange" />各级冷却出口温度 ·
              <span className="legend-dot is-blue" />各级冷却入口温度
            </p>
          </div>
          <div className="temp-modal-actions">
            <div className="temp-mode-pills" role="group" aria-label="切换右图对比工况">
              {(['6000m_a2_full', '6000m_a2_cruise', 'ground_standard'] as OperatingModeId[]).map(id => (
                <button key={id} type="button" className={current.id === id ? 'is-active' : ''}
                  onClick={() => onSelectMode(id)}>
                  {OPERATING_CASES[id].shortName}
                </button>
              ))}
            </div>
            <button type="button" className="temp-modal-close" onClick={onClose} aria-label="关闭温度对比图">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="temp-charts-grid">
          <StageProfileChart
            title="图 1：无废热循环基线（6000m / -24°C 直吹过冷态）"
            badge="现版未回热对比"
            data={noCycle}
            accent="cold"
          />
          <StageProfileChart
            title={`图 2：${current.shortName}（${current.badge}）`}
            badge="A2 类31F盘管+双模态阀控"
            data={current}
            accent="warm"
          />
        </div>

        <div className="temp-table-wrap">
          <table>
            <thead>
              <tr>
                <th>级数节点（{current.shortName}）</th>
                <th>冷却进风</th>
                <th>冷却出风</th>
                <th>闭式反应气入堆</th>
                <th>电堆核心均温</th>
                <th>上级暖风留用率</th>
                <th>可变进气罩开度</th>
                <th>外部补冷新风量</th>
                <th>热状态评价</th>
              </tr>
            </thead>
            <tbody>
              {current.stages.map(s => (
                <tr key={s.stage}>
                  <td><strong>第 {s.stage} 级凸台电堆</strong></td>
                  <td>{s.coolInC.toFixed(1)} °C</td>
                  <td>{s.coolOutC.toFixed(1)} °C</td>
                  <td>{s.reactInC.toFixed(1)} °C</td>
                  <td><strong>{s.stackAvgC.toFixed(1)} °C</strong></td>
                  <td>{s.stage === 1 ? `第0级盘管 ${current.hx0PowerKW.toFixed(1)} kW` : `${s.retainPct.toFixed(1)}%`}</td>
                  <td>{s.cowlOpeningPct === null ? '前端直进盘管' : `${s.cowlOpeningPct}%`}</td>
                  <td>{s.freshIntakeKgS.toFixed(3)} kg/s</td>
                  <td><span className="status-pill">{s.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
