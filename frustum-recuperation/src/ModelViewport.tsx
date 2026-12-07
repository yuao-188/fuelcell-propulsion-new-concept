import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createEngineeringMaterials } from './materials';
import { OPERATING_CASES, type OperatingModeId } from './thermalData';
// @ts-expect-error Shared untyped ES module with offline CSG builder.
import { parameters as P } from '../parameters.mjs';
// @ts-expect-error Shared deterministic intake kinematics solver.
import { getIntakeGeometry, getIntakeKinematics } from '../intake-kinematics.mjs';

const MODEL_REVISION = '20261207-40kw-a2-31f-recuperation';
const intakeStages: number[] = [...P.variableIntake.stages];
const intakeStageForView = (view: CameraView) => {
  const stage = Number(view.startsWith('intake') ? view.slice(6) : 0);
  return intakeStages.includes(stage) ? stage : 0;
};

export type CameraView =
  | 'perspective' | 'side' | 'front' | 'fan' | 'machinery' | 'compressor'
  | 'stage0Hx' | 'reactionHx' | 'interstageMix'
  | 'stacks' | 'cells' | 'stage1Pipes' | 'water' | 'intake2' | 'intake3' | 'intake4';

export type IntakePose = { opening: number; pitchDeg: number; yawDeg: number };
type IntakeGeometry = { id: string; positions: ArrayLike<number>; indices: ArrayLike<number> };

type Props = {
  viewMode: 'complete' | 'cutaway';
  sectionDepth: number;
  cameraView: CameraView;
  compressorView: 'passage' | 'rotors';
  operatingMode: OperatingModeId;
  showThermalFlow: boolean;
  showStage0Recuperator: boolean;
  showReactionRecuperator: boolean;
  showRecuperationPiping: boolean;
  showRecuperationValves: boolean;
  showInterstageMixer: boolean;
  showTailNozzle: boolean;
  showOuterShell: boolean;
  showFrontMount: boolean;
  showSupportFrame: boolean;
  showVariableIntake: boolean;
  showInterstageGuide: boolean;
  showStacks: boolean;
  showIntake: boolean;
  showIntakeInner: boolean;
  showCompressorCase: boolean;
  showAir: boolean;
  showHydrogen: boolean;
  showReturn: boolean;
  showCathodeWater: boolean;
  showAnodeSeparator: boolean;
  showMotorHeatRecovery: boolean;
  showWiring: boolean;
  resetKey: number;
  intake2: IntakePose;
  intake3: IntakePose;
  intake4: IntakePose;
};

type CalloutDef = {
  view: 'compressor' | 'stage0Hx' | 'reactionHx' | 'interstageMix';
  label: string;
  point: THREE.Vector3;
  basePoint: THREE.Vector3;
  row: number;
  rightSide: boolean;
  stage: number;
  kind: 'motor' | 'shaft' | 'bearing' | 'rotor' | 'diffuser' | 'backplate' | 'fixed';
  group: SVGGElement;
  line: SVGPolylineElement;
  dot: SVGCircleElement;
  text: SVGTextElement;
};

function tempToColor(tempC: number): THREE.Color {
  // -24°C: ice blue (#29b6f6), 0°C: sky (#38bdf8), +25°C: emerald (#10b981), +52°C: warm orange (#f97316), +70°C: red-orange (#ef4444)
  const stops: [number, THREE.Color][] = [
    [-25, new THREE.Color('#0ea5e9')],
    [0, new THREE.Color('#38bdf8')],
    [25, new THREE.Color('#10b981')],
    [46, new THREE.Color('#f59e0b')],
    [55, new THREE.Color('#f97316')],
    [72, new THREE.Color('#ef4444')],
  ];
  if (tempC <= stops[0][0]) return stops[0][1].clone();
  for (let i = 1; i < stops.length; i++) {
    if (tempC <= stops[i][0]) {
      const t = (tempC - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]);
      return stops[i - 1][1].clone().lerp(stops[i][1], t);
    }
  }
  return stops[stops.length - 1][1].clone();
}

const polarVec = (x: number, r: number, deg: number) => {
  const rad = (deg * Math.PI) / 180;
  return new THREE.Vector3(x, r * Math.cos(rad), r * Math.sin(rad));
};

type TracerBead = {
  mesh: THREE.Mesh;
  curve: THREE.CatmullRomCurve3;
  phase: number;
  speed: number;
  temps: number[];
  isReturnLoop?: boolean;
};

export default function ModelViewport(props: Props) {
  const host = useRef<HTMLDivElement>(null), latest = useRef(props);
  const [status, setStatus] = useState('正在加载 40 kW A2 废热回热精细实体模型…');
  useEffect(() => { latest.current = props; }, [props]);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, stencil: true }); }
    catch { setStatus('三维显示无法启动，请启用浏览器硬件加速后刷新。'); return; }

    renderer.setPixelRatio(Math.min(Math.max(window.devicePixelRatio, 2), 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.localClippingEnabled = true;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.setAttribute('aria-label', '40 kW 闭式凸台电堆 A2 类31F盘管废热回热三维模型');
    element.appendChild(renderer.domElement);

    const svgNS = 'http://www.w3.org/2000/svg';
    const callouts = document.createElementNS(svgNS, 'svg');
    callouts.setAttribute('class', 'compressor-callouts');
    callouts.setAttribute('aria-hidden', 'true');
    element.appendChild(callouts);

    const compressorX = (x: number) => P.compressor.front + (x - 480) * (P.compressor.outlet - P.compressor.front) / 210;
    const rawAnchors: [CalloutDef['view'], string, number[], number, boolean, number, CalloutDef['kind']][] = [
      ['compressor', '压气机驱动电机', [compressorX(497), 20, -12], 0.18, false, 1, 'motor'],
      ['compressor', '一级离心叶轮', [compressorX(536.638), 99.872, -14.368], 0.34, false, 1, 'rotor'],
      ['compressor', '一级扩压静叶', [compressorX(559.5), 151.548, -32.53], 0.50, false, 1, 'diffuser'],
      ['compressor', '一级背盘', [compressorX(546.5), 100, -18], 0.66, false, 1, 'backplate'],
      ['compressor', '共用传动轴', [602, 5, -3], 0.82, false, 0, 'shaft'],
      ['compressor', '后轴承座', [673, 14, -8], 0.24, true, 0, 'bearing'],
      ['compressor', '二级离心叶轮', [compressorX(601.584), 76.429, -8.628], 0.40, true, 2, 'rotor'],
      ['compressor', '二级扩压静叶', [compressorX(624), 122.831, -28.079], 0.56, true, 2, 'diffuser'],
      ['compressor', '二级背盘', [compressorX(613.5), 80, -15], 0.72, true, 2, 'backplate'],
      // New Scheme A2 Stage-0 31F Recuperator callouts
      ['stage0Hx', '类31F多层蛇形螺旋换热盘管束', [632, 152, -12], 0.24, false, 0, 'fixed'],
      ['stage0Hx', '第0级回热器外导流机匣', [612, 193, -8], 0.42, false, 0, 'fixed'],
      ['stage0Hx', '第0级回热器内锥导流套', [645, 102, -8], 0.60, false, 0, 'fixed'],
      ['stage0Hx', '放热尾气前集气环与外排口 (19.9°C)', [583, 198, -10], 0.76, false, 0, 'fixed'],
      ['stage0Hx', '前端回热调节蝶阀 V0 (地面关/高空开)', [762, 143, -247], 0.26, true, 0, 'fixed'],
      ['stage0Hx', '52°C 热冷却气进气分配环', [681, 198, -10], 0.48, true, 0, 'fixed'],
      ['stage0Hx', '第1级凸台电堆 (+25°C 预热入堆)', [745, 140, -12], 0.70, true, 0, 'fixed'],
      // Closed-cathode reaction air 31F conditioner callouts
      ['reactionHx', '中央高压闭式反应气总管', [760, 16, -4], 0.28, false, 0, 'fixed'],
      ['reactionHx', '闭式反应气31F螺旋盘管芯体', [820, 20.5, -4], 0.50, false, 0, 'fixed'],
      ['reactionHx', '反应气回热/微中冷换热套筒', [845, 24.2, -4], 0.72, false, 0, 'fixed'],
      ['reactionHx', '调温三通阀 Vr (双向锁温 55~56°C)', [790, 22, 31], 0.36, true, 0, 'fixed'],
      ['reactionHx', '第1级电堆闭式阴极支路', [725, 45, -2], 0.64, true, 0, 'fixed'],
      // Interstage split valve & lobed mixer callouts
      ['interstageMix', '第1级 52°C 热冷却排气收集罩', [1015, 155, -10], 0.25, false, 0, 'fixed'],
      ['interstageMix', '热冷却尾气回热采集母管口', [1016, 110, -190], 0.48, false, 0, 'fixed'],
      ['interstageMix', '级间暖风留用分流滑阀 Vs1 (64.5%)', [1066, 108, -8], 0.72, false, 0, 'fixed'],
      ['interstageMix', '二级可变进气罩 (高空28% / 地面85%)', [955, 220, -15], 0.28, true, 0, 'fixed'],
      ['interstageMix', '12瓣波瓣冷热静态掺混环 (->25°C)', [1084, 150, -10], 0.52, true, 0, 'fixed'],
      ['interstageMix', '第2级凸台电堆叠层冷却入口', [1115, 155, -10], 0.74, true, 0, 'fixed'],
    ];

    const calloutItems: CalloutDef[] = rawAnchors.map(([view, label, point, row, rightSide, stage, kind]) => {
      const group = document.createElementNS(svgNS, 'g'), line = document.createElementNS(svgNS, 'polyline');
      const dot = document.createElementNS(svgNS, 'circle'), text = document.createElementNS(svgNS, 'text');
      text.textContent = label;
      dot.setAttribute('r', '2.5');
      group.append(line, dot, text);
      callouts.append(group);
      return { view, label, point: new THREE.Vector3(...point), basePoint: new THREE.Vector3(...point), stage, kind, row, rightSide, group, line, dot, text };
    });

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#e9eef1');
    const finishes = createEngineeringMaterials(renderer);
    const camera = new THREE.PerspectiveCamera(30, 1, 1, 18000);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.09;
    controls.minDistance = 140;
    controls.maxDistance = 9000;
    controls.target.set(1000, 0, 0);

    const studio = new THREE.Scene();
    studio.background = new THREE.Color('#56616a');
    const cardGeometry = new THREE.BoxGeometry(1, 1, 1);
    const cardMaterials: THREE.MeshBasicMaterial[] = [];
    const card = (position: number[], scale: number[], intensity: number) => {
      const material = new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(intensity) });
      cardMaterials.push(material);
      const mesh = new THREE.Mesh(cardGeometry, material);
      mesh.position.fromArray(position);
      mesh.scale.fromArray(scale);
      studio.add(mesh);
    };
    card([0, 6, 1], [16, 0.1, 4], 3.8);
    card([-6, 2, 3], [0.1, 6, 11], 2.6);
    card([2, 1.4, 7], [13, 1.2, 0.1], 3);
    card([0, -1.6, 6], [16, 2.5, 0.1], 0.14);
    card([5, 3, -6], [7, 4, 0.1], 1.7);
    card([0, -6, 0], [16, 0.1, 12], 0.16);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const environment = pmrem.fromScene(studio, 0.04);
    scene.environment = environment.texture;
    scene.environmentIntensity = 0.95;
    cardGeometry.dispose();
    cardMaterials.forEach(m => m.dispose());

    scene.add(new THREE.HemisphereLight('#edf5ff', '#57636e', 0.38));
    const key = new THREE.DirectionalLight('#fff5e6', 2.15);
    key.position.set(100, 1800, 1400);
    key.target.position.set(1000, 0, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -1600, right: 1600, top: 1150, bottom: -1150, near: 50, far: 5000 });
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 1.1;
    key.shadow.radius = 3;
    scene.add(key, key.target);
    const fill = new THREE.DirectionalLight('#cbdfea', 0.58);
    fill.position.set(1900, 500, -1300);
    fill.target.position.set(1000, 0, 0);
    scene.add(fill, fill.target);
    const rim = new THREE.DirectionalLight('#f0f6ff', 1.05);
    rim.position.set(1800, 1500, -1100);
    rim.target.position.set(1000, 0, 0);
    scene.add(rim, rim.target);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.ShadowMaterial({ color: '#344656', opacity: 0.18 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(1000, -520, 0);
    floor.receiveShadow = true;
    scene.add(floor);
    const grid = new THREE.GridHelper(3600, 48, '#c6d2d9', '#d8e0e5');
    grid.position.set(1000, -522, 0);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.25;
    scene.add(grid);

    // =========================================================================
    // Dynamic Temperature-Colored Thermal Airflow Streamlines & Tracer Beads
    // =========================================================================
    const thermalFlowGroup = new THREE.Group();
    scene.add(thermalFlowGroup);
    const tracerBeads: TracerBead[] = [];
    const beadGeo = new THREE.SphereGeometry(3.4, 12, 12);

    function rebuildThermalStreams(modeId: OperatingModeId) {
      while (thermalFlowGroup.children.length) {
        const ch = thermalFlowGroup.children.pop()!;
        if ((ch as THREE.Mesh).geometry && (ch as THREE.Mesh).geometry !== beadGeo) {
          (ch as THREE.Mesh).geometry.dispose();
        }
        if ((ch as THREE.Mesh).material) {
          ((ch as THREE.Mesh).material as THREE.Material).dispose();
        }
      }
      tracerBeads.length = 0;

      const op = OPERATING_CASES[modeId];
      const addColoredStream = (pts: THREE.Vector3[], temps: number[], tubeR = 1.65, beadCount = 3, isReturnLoop = false) => {
        const curve = new THREE.CatmullRomCurve3(pts);
        const tubularSegments = 64;
        const geo = new THREE.TubeGeometry(curve, tubularSegments, tubeR, 8, false);
        const pos = geo.getAttribute('position');
        const colors = new Float32Array(pos.count * 3);
        const ringVerts = 9; // radialSegments(8) + 1
        for (let seg = 0; seg <= tubularSegments; seg++) {
          const u = seg / tubularSegments;
          const scaled = u * (temps.length - 1);
          const idx = Math.min(temps.length - 2, Math.floor(scaled));
          const f = scaled - idx;
          const temp = temps[idx] + (temps[idx + 1] - temps[idx]) * f;
          const col = tempToColor(temp);
          for (let rv = 0; rv < ringVerts; rv++) {
            const vi = seg * ringVerts + rv;
            if (vi < pos.count) {
              colors[vi * 3] = col.r;
              colors[vi * 3 + 1] = col.g;
              colors[vi * 3 + 2] = col.b;
            }
          }
        }
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        const mat = new THREE.MeshBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: isReturnLoop ? 0.85 : 0.62,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.visible = !isReturnLoop || op.v0OpeningPct > 0;
        thermalFlowGroup.add(mesh);

        for (let b = 0; b < beadCount; b++) {
          const bMat = new THREE.MeshBasicMaterial({ color: tempToColor(temps[0]) });
          const bMesh = new THREE.Mesh(beadGeo, bMat);
          bMesh.visible = mesh.visible;
          thermalFlowGroup.add(bMesh);
          tracerBeads.push({
            mesh: bMesh,
            curve,
            phase: b / beadCount,
            speed: isReturnLoop ? 0.24 : 0.20,
            temps,
            isReturnLoop,
          });
        }
      };

      // 1. Front cooling flow -> Stage 0 31F coils -> Stage 1 -> Stages 2..4
      for (const ang of [100, 175, 250, 290]) {
        const s1 = op.stages[0];
        addColoredStream(
          [
            polarVec(430, 172, ang),
            polarVec(576, 165, ang),
            polarVec(632, 152, ang),
            polarVec(692, 138, ang),
            polarVec(850, 128, ang),
            polarVec(998, 115, ang),
          ],
          [op.ambientC, op.ambientC, (op.ambientC + s1.coolInC) * 0.5, s1.coolInC, (s1.coolInC + s1.coolOutC) * 0.5, s1.coolOutC],
          1.6,
          3
        );
      }

      // 2. Stages 2, 3, 4 interstage cowl cold air + retained warm air -> lobed mixer -> downstream stack
      for (let st = 2; st <= 4; st++) {
        const sPrev = op.stages[st - 2];
        const sCur = op.stages[st - 1];
        const stackGeom = P.stacks[st - 1];
        const prevGeom = P.stacks[st - 2];
        for (const ang of [105, 255]) {
          // Cowl fresh air branch
          addColoredStream(
            [
              polarVec((prevGeom.front + prevGeom.rear) * 0.5, prevGeom.outer + 36, ang),
              polarVec(stackGeom.front - 45, stackGeom.outer - 8, ang),
              polarVec(stackGeom.front - 15, (stackGeom.inner + stackGeom.outer) * 0.52, ang),
              polarVec((stackGeom.front + stackGeom.rear) * 0.5, (stackGeom.inner + stackGeom.outer) * 0.48, ang),
              polarVec(stackGeom.rear, (stackGeom.rearInner + stackGeom.rearOuter) * 0.48, ang),
            ],
            [op.ambientC, op.ambientC, sCur.coolInC, (sCur.coolInC + sCur.coolOutC) * 0.5, sCur.coolOutC],
            1.45,
            3
          );
          // Warm retention branch through Vs window (only when vsRetainPct > 0)
          if (op.vsRetainPct > 0) {
            addColoredStream(
              [
                polarVec(prevGeom.rear - 8, (prevGeom.rearInner + prevGeom.rearOuter) * 0.48, ang + 15),
                polarVec(stackGeom.front - 30, stackGeom.inner + 14, ang + 15),
                polarVec(stackGeom.front - 14, (stackGeom.inner + stackGeom.outer) * 0.45, ang + 15),
              ],
              [sPrev.coolOutC, sPrev.coolOutC, sCur.coolInC],
              1.4,
              2
            );
          }
        }
      }

      // 3. Hot cooling air return loop via 60° and 300° ducts through V0 to Stage-0 31F coil
      for (const ang of [60, 300]) {
        addColoredStream(
          [
            polarVec(1016, 158, ang),
            polarVec(1016, 286, ang),
            polarVec(850, 286, ang),
            polarVec(762, 286, ang),
            polarVec(681, 286, ang),
            polarVec(681, 198, ang),
            polarVec(583, 198, ang + 15),
          ],
          [52.0, 52.0, 50.0, 48.0, 46.0, 38.0, op.hx0HotOutC ?? 20.0],
          1.85,
          4,
          true
        );
      }
    }

    rebuildThermalStreams(latest.current.operatingMode);

    let root: THREE.Group | undefined, cancelled = false, frame = 0, dirty = true;
    let priorOperatingMode: OperatingModeId | '' = '';
    controls.addEventListener('change', () => { dirty = true; });
    const meshes: THREE.Mesh[] = [];
    const isFirstStageStack = (mesh: THREE.Mesh) => mesh.userData.group === 'stacks' && Number(mesh.userData.stage) === 1;
    const isFirstStageInspection = (mesh: THREE.Mesh) => Boolean(mesh.userData.inspectionOnly) && Number(mesh.userData.inspectionStage) === 1;
    const variableMeshes = new Map<number, Map<string, THREE.Mesh>>();
    const priorIntake = new Map<number, string>();

    const layoutRear = Number(P.layoutRear ?? Math.max(P.outerShell.rear, P.stacks.at(-1).rear, P.pump.rear, P.air.end));
    const layoutFront = Math.min(P.outerShell.front, P.fan.spinnerFront);
    const modelBounds = new THREE.Box3(
      new THREE.Vector3(layoutFront, -P.outerShell.radius, -P.outerShell.radius),
      new THREE.Vector3(layoutRear, P.outerShell.radius, P.outerShell.radius)
    );
    const clipping = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
    const sections: { source: THREE.Mesh; stencil: THREE.Group; cap: THREE.Mesh }[] = [];
    const sectionLength = layoutRear - layoutFront + 220;
    const sectionCenter = (layoutFront + layoutRear) / 2;
    let capGeometry = new THREE.PlaneGeometry(sectionLength, P.outerShell.radius * 2 + 160);
    let priorReset = -1, priorCamera = '', priorMode = '', priorDepth = -1, priorVisibility = '';

    const inletFraming = (stage: number) => {
      const inlet = getIntakeKinematics(P, stage, { opening: 1, pitchDeg: 0, yawDeg: 0 });
      const S = P.stacks[stage - 1];
      return {
        front: inlet.lipCenter[0] - 35,
        rear: S.front + 100,
        radius: Math.max(S.outer + 30, inlet.conservativeEnvelopeRadius) + 12,
      };
    };

    function fit() {
      const view = latest.current.cameraView;
      const intakeStage = intakeStageForView(view);
      const direction =
        view === 'side' ? new THREE.Vector3(0, 0, 1)
        : view === 'front' ? new THREE.Vector3(-1, 0, 0)
        : view === 'fan' ? new THREE.Vector3(-1, 0.17, 0.5).normalize()
        : view === 'compressor' ? (latest.current.compressorView === 'rotors' ? new THREE.Vector3(-1, 0.25, 1.6).normalize() : new THREE.Vector3(-0.08, 0.08, 1).normalize())
        : view === 'stage0Hx' ? new THREE.Vector3(-0.42, 0.24, 1).normalize()
        : view === 'reactionHx' ? new THREE.Vector3(-0.18, 0.15, 1).normalize()
        : view === 'interstageMix' ? new THREE.Vector3(-0.28, 0.2, 1).normalize()
        : intakeStage ? new THREE.Vector3(-0.34, 0.25, 1).normalize()
        : view === 'machinery' ? new THREE.Vector3(0.2, 0.18, 1).normalize()
        : view === 'stage1Pipes' ? new THREE.Vector3(0.55, 0.22, 1).normalize()
        : view === 'cells' ? new THREE.Vector3(-0.65, 0.3, 1).normalize()
        : view === 'water' ? new THREE.Vector3(0.25, 0.2, 1).normalize()
        : new THREE.Vector3(-0.52, 0.30, 1).normalize();

      const first = P.stacks[0], last = P.stacks[P.stacks.length - 1], r = Math.max(...P.stacks.map((stack: { outer: number }) => stack.outer)) + 35;
      let box =
        view === 'fan' ? [[Math.min(-10, P.fan.spinnerFront - 10), P.fan.rear + 20], [-P.fan.radius - 15, P.fan.radius + 15], [-P.fan.radius - 15, P.fan.radius + 15]]
        : view === 'compressor' ? [[P.compressor.front - 15, P.compressor.outlet + 15], [-185, 230], [-180, 180]]
        : view === 'stage0Hx' ? [[555, 815], [-295, 295], [-295, 295]]
        : view === 'reactionHx' ? [[715, 895], [-75, 75], [-75, 75]]
        : view === 'interstageMix' ? [[935, 1150], [-250, 250], [-250, 250]]
        : view === 'machinery' ? [[P.motorHousing.front - 5, P.compressor.outlet + 15], [-190, 190], [-190, 190]]
        : view === 'stacks' ? [[565, last.rear + 185], [-r - 35, r + 35], [-r - 35, r + 35]]
        : view === 'cells' ? [[first.front - 20, first.rear + 20], [-first.outer - 20, first.outer + 20], [-first.outer - 20, first.outer + 20]]
        : view === 'water' ? [[last.rear + 5, Math.max(last.rear + 65, layoutRear - 15)], [-120, 120], [-120, 120]]
        : [[modelBounds.min.x - 18, modelBounds.max.x + 18], [modelBounds.min.y - 20, modelBounds.max.y + 20], [modelBounds.min.z - 20, modelBounds.max.z + 20]];

      if (intakeStage) {
        const inlet = inletFraming(intakeStage);
        box = [[inlet.front, inlet.rear], [-inlet.radius, inlet.radius], [-inlet.radius, inlet.radius]];
      }
      if (view === 'water') {
        const waterBounds = new THREE.Box3();
        meshes.filter(mesh => ['cathodeSeparator', 'anodeSeparator'].includes(mesh.userData.group))
          .forEach(mesh => waterBounds.expandByObject(mesh));
        if (!waterBounds.isEmpty()) {
          waterBounds.expandByScalar(45);
          box = ['x', 'y', 'z'].map(axis => [waterBounds.min[axis as 'x' | 'y' | 'z'], waterBounds.max[axis as 'x' | 'y' | 'z']]);
        }
      }
      if (view === 'stage1Pipes') {
        const inspectionBounds = new THREE.Box3();
        meshes.filter(mesh => isFirstStageStack(mesh) || isFirstStageInspection(mesh))
          .forEach(mesh => inspectionBounds.expandByObject(mesh));
        if (!inspectionBounds.isEmpty()) {
          inspectionBounds.expandByScalar(20);
          box = ['x', 'y', 'z'].map(axis => [inspectionBounds.min[axis as 'x' | 'y' | 'z'], inspectionBounds.max[axis as 'x' | 'y' | 'z']]);
        } else box = [[first.front - 35, first.rear + 65], [-first.outer - 25, first.outer + 25], [-first.outer - 25, first.outer + 25]];
      }

      const target = new THREE.Vector3(...box.map(range => (range[0] + range[1]) / 2) as [number, number, number]);
      controls.target.copy(target);
      const right = new THREE.Vector3().crossVectors(camera.up, direction).normalize(), up = new THREE.Vector3().crossVectors(direction, right);
      const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), tanH = tanV * camera.aspect;
      let distance = 0;
      for (const x of box[0]) for (const y of box[1]) for (const z of box[2]) {
        const p = new THREE.Vector3(x, y, z).sub(target), depth = p.dot(direction);
        distance = Math.max(distance, depth + Math.abs(p.dot(right)) / tanH, depth + Math.abs(p.dot(up)) / tanV);
      }
      const hasCallouts = ['compressor', 'stage0Hx', 'reactionHx', 'interstageMix'].includes(view);
      const frameMargin = hasCallouts ? 1.14 : 1.015;
      camera.position.copy(target).add(direction.multiplyScalar(distance * frameMargin));
      controls.update();
      dirty = true;
    }

    const disposeObject = (object: THREE.Object3D) => object.traverse(item => {
      const mesh = item as THREE.Mesh;
      mesh.geometry?.dispose();
      if (mesh.material) (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(m => m.dispose());
    });

    function addSection(mesh: THREE.Mesh, index: number) {
      const stencil = new THREE.Group();
      stencil.matrixAutoUpdate = false;
      const base = new THREE.MeshBasicMaterial({ depthWrite: false, depthTest: false, colorWrite: false, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, clippingPlanes: [clipping] });
      const back = base.clone();
      back.side = THREE.BackSide;
      back.clippingPlanes = [clipping];
      back.stencilFail = back.stencilZFail = back.stencilZPass = THREE.IncrementWrapStencilOp;
      const front = base.clone();
      front.side = THREE.FrontSide;
      front.clippingPlanes = [clipping];
      front.stencilFail = front.stencilZFail = front.stencilZPass = THREE.DecrementWrapStencilOp;
      [back, front].forEach((material, i) => {
        const m = new THREE.Mesh(mesh.geometry, material);
        m.renderOrder = index * 4 + i + 1;
        stencil.add(m);
      });
      base.dispose();
      const source = mesh.material as THREE.MeshStandardMaterial;
      const material = finishes.section(source, mesh.userData);
      const cap = new THREE.Mesh(capGeometry, material);
      cap.position.set(sectionCenter, 0, 0);
      cap.renderOrder = index * 4 + 3;
      cap.onAfterRender = () => renderer.clearStencil();
      scene.add(stencil, cap);
      sections.push({ source: mesh, stencil, cap });
    }

    function updateIntake(stage: number, pose: IntakePose) {
      const stageMeshes = variableMeshes.get(stage);
      if (!stageMeshes?.size) return;
      const key = `${pose.opening}/${pose.pitchDeg}/${pose.yawDeg}`;
      if (priorIntake.get(stage) === key) return;
      const shape = getIntakeGeometry(P, stage, pose) as IntakeGeometry[];
      for (const part of shape) {
        const source = stageMeshes.get(part.id);
        if (!source || source.userData.fixedGeometry === true) continue;
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(Array.from(part.positions), 3));
        geometry.setIndex(Array.from(part.indices));
        geometry.computeVertexNormals();
        geometry.computeBoundingBox();
        geometry.computeBoundingSphere();
        const previous = source.geometry;
        source.geometry = geometry;
        for (const section of sections) if (section.source === source) {
          section.stencil.children.forEach(child => { (child as THREE.Mesh).geometry = geometry; });
        }
        previous.dispose();
      }
      priorIntake.set(stage, key);
      dirty = true;
    }

    function updateIntakes(p: Props) {
      const poses: Record<number, IntakePose> = { 2: p.intake2, 3: p.intake3, 4: p.intake4 };
      for (const stage of intakeStages) if (poses[stage]) updateIntake(stage, poses[stage]);
    }

    function applyValvePoses(modeId: OperatingModeId) {
      const op = OPERATING_CASES[modeId];
      // Slide Vs1~Vs3 axially: 0 mm = open (64.5% retention), +7.5 mm = closed (0% retention)
      const vsShift = op.vsRetainPct > 0 ? 0 : 7.5;
      for (const mesh of meshes) {
        const id = String(mesh.userData.id ?? '');
        if (id.startsWith('interstage-split-valve-vs-')) {
          mesh.position.x = vsShift;
          mesh.updateMatrixWorld(true);
        }
      }
      dirty = true;
    }

    const modelUrl = new URL(`model.glb?v=${MODEL_REVISION}`, document.baseURI);
    const modelRequest = new AbortController();
    const loadFailed = () => { if (!cancelled) setStatus('模型加载失败，请刷新页面重试。'); };

    fetch(modelUrl, { signal: modelRequest.signal }).then(response => {
      if (!response.ok) throw new Error(`Model HTTP ${response.status}`);
      return response.arrayBuffer();
    }).then(data => {
      if (cancelled) return;
      new GLTFLoader().parse(data, new URL('.', modelUrl).href, gltf => {
        if (cancelled) { disposeObject(gltf.scene); return; }
        root = gltf.scene;
        scene.add(root);
        root.traverse(item => {
          if (!(item instanceof THREE.Mesh)) return;
          meshes.push(item);
          item.renderOrder = 100000;
          item.castShadow = true;
          item.receiveShadow = true;
          const source = item.material as THREE.MeshStandardMaterial;
          item.material = finishes.create(source, item.userData);
          if (item.userData.inspectionOnly) item.visible = false;
          if (item.userData.clip && !item.userData.inspectionOnly) addSection(item, sections.length);
          const variableStage = Number(item.userData.variableStage);
          if (intakeStages.includes(variableStage)) {
            if (!variableMeshes.has(variableStage)) variableMeshes.set(variableStage, new Map());
            variableMeshes.get(variableStage)!.set(String(item.userData.id), item);
          }
        });

        for (const label of calloutItems) {
          if (label.view !== 'compressor' || label.kind === 'fixed') continue;
          if (label.kind === 'motor' || label.kind === 'shaft' || label.kind === 'bearing') {
            const driveIds = { motor: 'compressor-motor-1', shaft: 'compressor-common-shaft', bearing: 'compressor-rear-bearing-support' };
            const part = meshes.find(mesh => mesh.userData.id === driveIds[label.kind as 'motor' | 'shaft' | 'bearing']);
            const anchor = part?.userData.labelAnchorMm;
            label.point.copy(label.basePoint);
            if (Array.isArray(anchor) && anchor.length === 3) label.point.fromArray(anchor);
            continue;
          }
          const rotor = meshes.find(mesh => mesh.userData.id === `compressor-rotor-${label.stage}`);
          let radialScale = Number(rotor?.userData.radialScaleToPrevious ?? 1);
          if (!Number.isFinite(radialScale) || radialScale <= 0) radialScale = 1;
          if (label.kind === 'diffuser') {
            const diffuser = meshes.find(mesh => mesh.userData.id === `compressor-diffuser-${label.stage}`);
            const inner = Number(diffuser?.userData.innerRadiusMm), outer = Number(diffuser?.userData.outerRadiusAtFrontMm);
            if (Number.isFinite(inner) && Number.isFinite(outer) && outer > inner) {
              radialScale = (inner + outer) / 2 / Math.hypot(label.basePoint.y, label.basePoint.z);
            }
          }
          label.point.copy(label.basePoint);
          label.point.y *= radialScale;
          label.point.z *= radialScale;
        }

        root.updateMatrixWorld(true);
        updateIntakes(latest.current);
        applyValvePoses(latest.current.operatingMode);
        modelBounds.setFromObject(root);
        const assemblySize = modelBounds.getSize(new THREE.Vector3()), assemblyCenter = modelBounds.getCenter(new THREE.Vector3());
        const oldCapGeometry = capGeometry;
        capGeometry = new THREE.PlaneGeometry(assemblySize.x + 160, assemblySize.y + 160);
        for (const { cap } of sections) {
          cap.geometry = capGeometry;
          cap.position.x = assemblyCenter.x;
          cap.position.y = assemblyCenter.y;
        }
        oldCapGeometry.dispose();
        floor.position.set(assemblyCenter.x, modelBounds.min.y - 12, 0);
        grid.position.set(assemblyCenter.x, modelBounds.min.y - 14, 0);
        setStatus('');
        priorMode = '';
        priorDepth = -1;
        priorVisibility = '';
        fit();
      }, loadFailed);
    }).catch(loadFailed);

    const resize = () => {
      const width = element.clientWidth, height = element.clientHeight;
      if (width < 1 || height < 1) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      fit();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();

    let lastTime = performance.now();
    const render = (now = performance.now()) => {
      frame = requestAnimationFrame(render);
      const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000));
      lastTime = Math.max(lastTime, now);
      const p = latest.current;

      if (priorOperatingMode !== p.operatingMode) {
        rebuildThermalStreams(p.operatingMode);
        applyValvePoses(p.operatingMode);
        priorOperatingMode = p.operatingMode;
        dirty = true;
      }

      thermalFlowGroup.visible = p.showThermalFlow && !['compressor', 'cells', 'stage1Pipes', 'water'].includes(p.cameraView);
      if (thermalFlowGroup.visible && tracerBeads.length > 0) {
        const op = OPERATING_CASES[p.operatingMode];
        for (const b of tracerBeads) {
          if (b.isReturnLoop && op.v0OpeningPct <= 0) {
            b.mesh.visible = false;
            continue;
          }
          b.mesh.visible = true;
          b.phase = (b.phase + dt * b.speed) % 1;
          b.curve.getPointAt(b.phase, b.mesh.position);
          const scaled = b.phase * (b.temps.length - 1);
          const idx = Math.min(b.temps.length - 2, Math.floor(scaled));
          const f = scaled - idx;
          const temp = b.temps[idx] + (b.temps[idx + 1] - b.temps[idx]) * f;
          (b.mesh.material as THREE.MeshBasicMaterial).color.copy(tempToColor(temp));
        }
        dirty = true;
      }

      updateIntakes(p);
      const cameraKey = `${p.cameraView}:${p.compressorView}`;
      const isolated = p.cameraView === 'compressor', rotors = isolated && p.compressorView === 'rotors';
      const stackDetail = p.cameraView === 'cells';
      const stage1Pipes = p.cameraView === 'stage1Pipes';
      const intakeStage = intakeStageForView(p.cameraView);
      const modeKey = `${p.viewMode}:${isolated}:${rotors}:${intakeStage}:${stackDetail}:${stage1Pipes}:${p.cameraView}`;
      const cut = stage1Pipes || (p.viewMode === 'cutaway' && !rotors);

      if (priorReset !== p.resetKey || priorCamera !== cameraKey) {
        fit();
        priorReset = p.resetKey;
        priorCamera = cameraKey;
      }
      if (priorMode !== modeKey || priorDepth !== p.sectionDepth) {
        const assemblyClipRadius = Math.max(Math.abs(modelBounds.min.z), Math.abs(modelBounds.max.z)) + 2;
        const localRadius =
          isolated ? 180
          : p.cameraView === 'reactionHx' ? 70
          : p.cameraView === 'stage0Hx' ? 295
          : p.cameraView === 'interstageMix' ? 250
          : intakeStage ? inletFraming(intakeStage).radius
          : stackDetail ? P.stacks[0].outer + 2
          : assemblyClipRadius;
        clipping.constant = stage1Pipes ? 0 : localRadius * (1 - (2 * p.sectionDepth) / 100);
        if (priorMode !== modeKey) for (const mesh of meshes) {
          const material = mesh.material as THREE.MeshStandardMaterial;
          const clipMesh = cut && Boolean(mesh.userData.clip) && !mesh.userData.inspectionOnly && (!stage1Pipes || isFirstStageStack(mesh));
          material.clippingPlanes = clipMesh ? [clipping] : [];
          material.needsUpdate = true;
        }
        for (const { cap } of sections) cap.position.z = clipping.constant;
        priorMode = modeKey;
        priorDepth = p.sectionDepth;
        dirty = true;
      }

      const visibility = [
        p.cameraView, isolated, rotors, intakeStage, stackDetail, stage1Pipes,
        p.showStage0Recuperator, p.showReactionRecuperator, p.showRecuperationPiping,
        p.showRecuperationValves, p.showInterstageMixer, p.showTailNozzle,
        p.showOuterShell, p.showFrontMount, p.showSupportFrame, p.showVariableIntake,
        p.showInterstageGuide, p.showStacks, p.showAir, p.showHydrogen, p.showReturn,
        p.showIntake, p.showIntakeInner, p.showCompressorCase, p.showCathodeWater,
        p.showAnodeSeparator, p.showMotorHeatRecovery, p.showWiring,
      ].join();

      if (priorVisibility !== visibility) {
        const visible: Record<string, boolean> = {
          stage0Recuperator: p.showStage0Recuperator,
          reactionRecuperator: p.showReactionRecuperator,
          recuperationPiping: p.showRecuperationPiping,
          recuperationValves: p.showRecuperationValves,
          interstageMixer: p.showInterstageMixer,
          tailNozzle: p.showTailNozzle,
          outerShell: p.showOuterShell,
          frontMount: p.showFrontMount,
          supportFrame: p.showSupportFrame,
          variableIntake: p.showVariableIntake,
          interstageGuide: p.showInterstageGuide,
          intakeOuter: p.showIntake,
          intakeInner: p.showIntakeInner,
          compressorCase: p.showCompressorCase,
          stacks: p.showStacks,
          air: p.showAir,
          hydrogen: p.showHydrogen,
          return: p.showReturn,
          anodeInternal: p.showHydrogen || p.showReturn,
          cathodeExhaust: p.showCathodeWater,
          cathodeSeparator: p.showCathodeWater,
          cathodeDrain: p.showCathodeWater,
          anodeSeparator: p.showAnodeSeparator,
          anodeDrain: p.showAnodeSeparator,
          motorHeatRecovery: p.showMotorHeatRecovery,
          wiring: p.showWiring,
        };
        meshes.forEach(mesh => {
          const id = String(mesh.userData.id ?? '');
          const group = String(mesh.userData.group ?? '');
          const stage = Number(mesh.userData.stage);
          if (mesh.userData.inspectionOnly) {
            mesh.visible = stage1Pipes && isFirstStageInspection(mesh) && (visible[group] ?? false);
          } else if (stage1Pipes) {
            mesh.visible = (isFirstStageStack(mesh) && p.showStacks)
              || (group === 'reactionRecuperator' && p.showReactionRecuperator)
              || (id === 'reaction-3way-valve-vr' && p.showRecuperationValves);
          } else if (isolated) {
            mesh.visible = id.startsWith('compressor-') && !(rotors && group === 'compressorCase');
          } else if (p.cameraView === 'reactionHx') {
            mesh.visible = (isFirstStageStack(mesh) && p.showStacks)
              || (group === 'air' && p.showAir)
              || (group === 'reactionRecuperator' && p.showReactionRecuperator)
              || (id === 'reaction-3way-valve-vr' && p.showRecuperationValves);
          } else if (stackDetail) {
            mesh.visible = group === 'stacks' && stage === 1 && p.showStacks;
          } else if (intakeStage) {
            mesh.visible =
              (group === 'variableIntake' && Number(mesh.userData.variableStage) === intakeStage && p.showVariableIntake)
              || (group === 'stacks' && (stage === intakeStage || stage === intakeStage - 1) && p.showStacks)
              || (group === 'interstageGuide' && stage === intakeStage && id !== 'final-exhaust-guide' && p.showInterstageGuide)
              || (group === 'interstageMixer' && stage === intakeStage && p.showInterstageMixer)
              || (id === `interstage-split-valve-vs-${intakeStage - 1}` && p.showRecuperationValves);
          } else {
            mesh.visible = visible[group] ?? true;
          }
        });
        priorVisibility = visibility;
        dirty = true;
      }

      for (const { source, stencil, cap } of sections) {
        if (!source.geometry.boundingBox) source.geometry.computeBoundingBox();
        source.updateWorldMatrix(true, false);
        stencil.matrix.copy(source.matrixWorld);
        stencil.matrixWorldNeedsUpdate = true;
        const bounds = source.geometry.boundingBox!.clone().applyMatrix4(source.matrixWorld);
        const clipped = Boolean((source.material as THREE.MeshStandardMaterial).clippingPlanes?.length);
        stencil.visible = cap.visible = source.visible && clipped && clipping.constant > bounds.min.z && clipping.constant < bounds.max.z;
      }

      controls.update();
      const specialCloseup = ['compressor', 'reactionHx', 'cells', 'stage1Pipes'].includes(p.cameraView) || Boolean(intakeStage);
      grid.visible = floor.visible = p.cameraView !== 'front' && !specialCloseup;

      if (dirty) {
        renderer.render(scene, camera);
        const activeCalloutView = (['compressor', 'stage0Hx', 'reactionHx', 'interstageMix'] as const).find(v => v === p.cameraView);
        callouts.style.display = activeCalloutView ? 'block' : 'none';
        if (activeCalloutView) {
          const w = element.clientWidth, h = element.clientHeight;
          callouts.setAttribute('viewBox', `0 0 ${w} ${h}`);
          for (const label of calloutItems) {
            if (label.view !== activeCalloutView) {
              label.group.style.display = 'none';
              continue;
            }
            const projected = label.point.clone().project(camera), x = ((projected.x + 1) * w) / 2, y = ((1 - projected.y) * h) / 2;
            const edge = label.rightSide ? w - 18 : 18, baseline = label.row * h;
            const end = label.rightSide ? w - 165 : 165;
            label.group.style.display = (projected.z > 1 || projected.z < -1) ? 'none' : '';
            label.line.setAttribute('points', `${x},${y} ${end},${baseline + 5} ${edge},${baseline + 5}`);
            label.dot.setAttribute('cx', String(x));
            label.dot.setAttribute('cy', String(y));
            label.text.setAttribute('x', String(edge));
            label.text.setAttribute('y', String(baseline));
            label.text.setAttribute('text-anchor', label.rightSide ? 'end' : 'start');
          }
        }
        dirty = false;
      }
    };
    render();

    return () => {
      cancelled = true;
      modelRequest.abort();
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      if (root) disposeObject(root);
      disposeObject(thermalFlowGroup);
      beadGeo.dispose();
      sections.forEach(({ stencil, cap }) => {
        stencil.children.forEach(o => ((o as THREE.Mesh).material as THREE.Material).dispose());
        (cap.material as THREE.Material).dispose();
      });
      capGeometry.dispose();
      disposeObject(grid);
      disposeObject(floor);
      finishes.dispose();
      environment.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      callouts.remove();
    };
  }, []);

  return (
    <div className="model-viewport" style={{ position: 'relative' }}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} />
      {status && (
        <div role="status" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', zIndex: 1, color: '#68808d', fontSize: 13 }}>
          {status}
        </div>
      )}
    </div>
  );
}
