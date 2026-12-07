export type OperatingModeId = '6000m_a2_full' | '6000m_a2_cruise' | 'ground_standard' | '6000m_no_cycle';

export type StageThermalPoint = {
  stage: 1 | 2 | 3 | 4;
  coolInC: number;
  coolOutC: number;
  reactInC: number;
  stackLeadC: number;
  stackAvgC: number;
  coolStageFlowKgS: number;
  freshIntakeKgS: number;
  retainPct: number;
  cowlOpeningPct: number | null;
  status: string;
};

export type OperatingCase = {
  id: OperatingModeId;
  shortName: string;
  badge: string;
  subtitle: string;
  altitudeM: number;
  ambientC: number;
  ambientKPa: number;
  grossPowerKW: number;
  compressorPR: number;
  compressorOutC: number;
  compressorElecKW: number;
  cellVoltageV: number;
  stackEffLhvPct: number;
  wasteHeatKW: number;
  hx0PowerKW: number;
  hx0HotOutC: number | null;
  hxReactPowerKW: number;
  hxReactMode: string;
  v0OpeningPct: number;
  vsRetainPct: number;
  cowlDefaultOpening: number;
  freshAirTotalKgS: number;
  systemEffPct: number;
  recuperationActive: boolean;
  stages: StageThermalPoint[];
};

export const OPERATING_CASES: Record<OperatingModeId, OperatingCase> = {
  '6000m_a2_full': {
    id: '6000m_a2_full',
    shortName: '6000m 满载 · A2回热',
    badge: '设计基准点 · 40 kW / PR 2.44',
    subtitle: '第0级31F盘管预热16.8 kW + 级间64.5%暖风掺混 + 反应气微中冷锁温56°C',
    altitudeM: 6000,
    ambientC: -24.0,
    ambientKPa: 47.18,
    grossPowerKW: 40.0,
    compressorPR: 2.44,
    compressorOutC: 70.6,
    compressorElecKW: 4.55,
    cellVoltageV: 0.640,
    stackEffLhvPct: 51.0,
    wasteHeatKW: 38.38,
    hx0PowerKW: 16.75,
    hx0HotOutC: 19.9,
    hxReactPowerKW: -0.66,
    hxReactMode: '微中冷锁温 (70.6°C → 56.0°C)',
    v0OpeningPct: 78,
    vsRetainPct: 64.5,
    cowlDefaultOpening: 0.28,
    freshAirTotalKgS: 0.730,
    systemEffPct: 49.5,
    recuperationActive: true,
    stages: [
      { stage: 1, coolInC: 25.0, coolOutC: 52.0, reactInC: 56.0, stackLeadC: 58.5, stackAvgC: 62.5, coolStageFlowKgS: 0.354, freshIntakeKgS: 0.354, retainPct: 0, cowlOpeningPct: null, status: '31F盘管预热 · 高效均温' },
      { stage: 2, coolInC: 25.0, coolOutC: 52.0, reactInC: 56.0, stackLeadC: 58.5, stackAvgC: 62.5, coolStageFlowKgS: 0.354, freshIntakeKgS: 0.126, retainPct: 64.5, cowlOpeningPct: 28, status: '波瓣冷热掺混 · 高效均温' },
      { stage: 3, coolInC: 25.0, coolOutC: 52.0, reactInC: 56.0, stackLeadC: 58.5, stackAvgC: 62.5, coolStageFlowKgS: 0.354, freshIntakeKgS: 0.126, retainPct: 64.5, cowlOpeningPct: 28, status: '波瓣冷热掺混 · 高效均温' },
      { stage: 4, coolInC: 25.0, coolOutC: 52.0, reactInC: 56.0, stackLeadC: 58.5, stackAvgC: 62.5, coolStageFlowKgS: 0.354, freshIntakeKgS: 0.126, retainPct: 64.5, cowlOpeningPct: 28, status: '波瓣冷热掺混 · 尾喷增推' },
    ],
  },
  '6000m_a2_cruise': {
    id: '6000m_a2_cruise',
    shortName: '6000m 巡航 · 双路回热',
    badge: '部分功率巡航 · 24 kW / PR 1.65',
    subtitle: '压气机降速出口仅25.7°C，反应气31F盘管与第0级盘管同步利用电堆废热回热升温',
    altitudeM: 6000,
    ambientC: -24.0,
    ambientKPa: 47.18,
    grossPowerKW: 24.0,
    compressorPR: 1.65,
    compressorOutC: 25.7,
    compressorElecKW: 1.55,
    cellVoltageV: 0.675,
    stackEffLhvPct: 53.8,
    wasteHeatKW: 20.59,
    hx0PowerKW: 9.91,
    hx0HotOutC: 19.2,
    hxReactPowerKW: 0.72,
    hxReactMode: '废热回热升温 (25.7°C → 55.0°C)',
    v0OpeningPct: 82,
    vsRetainPct: 65.8,
    cowlDefaultOpening: 0.22,
    freshAirTotalKgS: 0.388,
    systemEffPct: 55.3,
    recuperationActive: true,
    stages: [
      { stage: 1, coolInC: 26.0, coolOutC: 52.0, reactInC: 55.0, stackLeadC: 58.0, stackAvgC: 61.5, coolStageFlowKgS: 0.197, freshIntakeKgS: 0.197, retainPct: 0, cowlOpeningPct: null, status: '双路回热锁温 · 高电效率' },
      { stage: 2, coolInC: 26.0, coolOutC: 52.0, reactInC: 55.0, stackLeadC: 58.0, stackAvgC: 61.5, coolStageFlowKgS: 0.197, freshIntakeKgS: 0.067, retainPct: 65.8, cowlOpeningPct: 22, status: '双路回热锁温 · 高电效率' },
      { stage: 3, coolInC: 26.0, coolOutC: 52.0, reactInC: 55.0, stackLeadC: 58.0, stackAvgC: 61.5, coolStageFlowKgS: 0.197, freshIntakeKgS: 0.067, retainPct: 65.8, cowlOpeningPct: 22, status: '双路回热锁温 · 高电效率' },
      { stage: 4, coolInC: 26.0, coolOutC: 52.0, reactInC: 55.0, stackLeadC: 58.0, stackAvgC: 61.5, coolStageFlowKgS: 0.197, freshIntakeKgS: 0.067, retainPct: 65.8, cowlOpeningPct: 22, status: '双路回热锁温 · 减阻增推' },
    ],
  },
  'ground_standard': {
    id: 'ground_standard',
    shortName: '0m 地面 · 关阀直冷',
    badge: '地面起飞标准日 · +20°C / PR 1.25',
    subtitle: '控制阀 V0 与级间滑阀 Vs1~3 全关，进气罩大开至 85% 直引新风，防后级过热',
    altitudeM: 0,
    ambientC: 20.0,
    ambientKPa: 101.33,
    grossPowerKW: 40.0,
    compressorPR: 1.25,
    compressorOutC: 45.7,
    compressorElecKW: 1.25,
    cellVoltageV: 0.650,
    stackEffLhvPct: 51.8,
    wasteHeatKW: 37.17,
    hx0PowerKW: 0,
    hx0HotOutC: null,
    hxReactPowerKW: 0.36,
    hxReactMode: '轻度回热 (45.7°C → 54.0°C)',
    v0OpeningPct: 0,
    vsRetainPct: 0,
    cowlDefaultOpening: 0.85,
    freshAirTotalKgS: 1.423,
    systemEffPct: 50.0,
    recuperationActive: false,
    stages: [
      { stage: 1, coolInC: 20.5, coolOutC: 46.5, reactInC: 54.0, stackLeadC: 56.5, stackAvgC: 61.0, coolStageFlowKgS: 0.356, freshIntakeKgS: 0.356, retainPct: 0, cowlOpeningPct: null, status: 'V0关闭直冷 · 温度理想' },
      { stage: 2, coolInC: 20.5, coolOutC: 46.5, reactInC: 54.0, stackLeadC: 56.5, stackAvgC: 61.0, coolStageFlowKgS: 0.356, freshIntakeKgS: 0.356, retainPct: 0, cowlOpeningPct: 85, status: 'Vs全排大开度 · 防过热' },
      { stage: 3, coolInC: 20.5, coolOutC: 46.5, reactInC: 54.0, stackLeadC: 56.5, stackAvgC: 61.0, coolStageFlowKgS: 0.356, freshIntakeKgS: 0.356, retainPct: 0, cowlOpeningPct: 85, status: 'Vs全排大开度 · 防过热' },
      { stage: 4, coolInC: 20.5, coolOutC: 46.5, reactInC: 54.0, stackLeadC: 56.5, stackAvgC: 61.0, coolStageFlowKgS: 0.356, freshIntakeKgS: 0.356, retainPct: 0, cowlOpeningPct: 85, status: 'Vs全排大开度 · 防过热' },
    ],
  },
  '6000m_no_cycle': {
    id: '6000m_no_cycle',
    shortName: '6000m 无循环基线',
    badge: '现版未改进对比态 · 过冷降效',
    subtitle: '-24°C 高空冷风直吹第1级与级间进气罩，1~4级严重过冷 (15.5~25.6°C)，极化损失剧增',
    altitudeM: 6000,
    ambientC: -24.0,
    ambientKPa: 47.18,
    grossPowerKW: 40.0,
    compressorPR: 2.44,
    compressorOutC: 70.6,
    compressorElecKW: 5.12,
    cellVoltageV: 0.575,
    stackEffLhvPct: 45.8,
    wasteHeatKW: 47.23,
    hx0PowerKW: 0,
    hx0HotOutC: null,
    hxReactPowerKW: 0,
    hxReactMode: '无控温直通 (沿程散冷 61→48°C)',
    v0OpeningPct: 0,
    vsRetainPct: 0,
    cowlDefaultOpening: 0.55,
    freshAirTotalKgS: 1.235,
    systemEffPct: 38.7,
    recuperationActive: false,
    stages: [
      { stage: 1, coolInC: -24.0, coolOutC: 6.9, reactInC: 61.6, stackLeadC: -6.0, stackAvgC: 15.5, coolStageFlowKgS: 0.380, freshIntakeKgS: 0.380, retainPct: 0, cowlOpeningPct: null, status: '严重过冷 · 前缘结冰风险' },
      { stage: 2, coolInC: -16.3, coolOutC: 14.6, reactInC: 57.1, stackLeadC: 1.7, stackAvgC: 23.2, coolStageFlowKgS: 0.380, freshIntakeKgS: 0.285, retainPct: 25.0, cowlOpeningPct: 55, status: '冷风直兜过冷 · 效率骤降' },
      { stage: 3, coolInC: -14.3, coolOutC: 16.6, reactInC: 52.6, stackLeadC: 3.7, stackAvgC: 25.1, coolStageFlowKgS: 0.380, freshIntakeKgS: 0.285, retainPct: 25.0, cowlOpeningPct: 55, status: '冷风直兜过冷 · 效率骤降' },
      { stage: 4, coolInC: -13.9, coolOutC: 17.1, reactInC: 48.1, stackLeadC: 4.1, stackAvgC: 25.6, coolStageFlowKgS: 0.380, freshIntakeKgS: 0.285, retainPct: 25.0, cowlOpeningPct: 55, status: '冷风直兜过冷 · 冲压阻力大' },
    ],
  },
};
