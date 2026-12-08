import * as THREE from 'three';

export interface StackStage {
  index: number;
  front: number;
  rear: number;
  length: number;
  innerFront: number;
  innerRear: number;
  outerFront: number;
  outerRear: number;
  count: number;
  finFront: number;
  finRear: number;
  finTravel: number;
}

const TAU = 2 * Math.PI;
const V = THREE.Vector3;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const ease = (t: number) => t * t * (3 - 2 * t);
const profiles = [
  [300, 70, 40, 192, 162, 56], [250, 88, 58, 212, 182, 64],
  [220, 110, 80, 232, 202, 72], [242, 121, 88, 255.2, 222.2, 80],
  [266.2, 133.1, 96.8, 280.72, 244.42, 88],
];
let nextFront = 700;
export const STAGES: StackStage[] = profiles.map(([l, i0, i1, o0, o1, count], i) => {
  const front = nextFront, length = l * .8;
  nextFront += length + 80;
  return { index: i + 1, front, rear: front + length, length, innerFront: .8 * i0,
    innerRear: .8 * i1, outerFront: .8 * o0, outerRear: .8 * o1, count,
    finFront: front + length * .71, finRear: front + length * .88, finTravel: .8 * o1 * .12 };
});

export function radiusAt(s: StackStage, x: number, side: 'inner' | 'outer' = 'outer') {
  const t = clamp((x - s.front) / s.length, 0, 1);
  return side === 'outer' ? lerp(s.outerFront, s.outerRear, t) : lerp(s.innerFront, s.innerRear, t);
}

export const angleForCell = (s: StackStage, i: number) => TAU * i / s.count;
export const hoodFront = (s: StackStage) => s.front + s.length * .54;

/** Inner surface of the fixed external scoop. */
export function inletHoodRadius(s: StackStage, x: number) {
  const next = STAGES[s.index];
  const lip = Math.max(next?.outerFront ?? s.outerFront,
    radiusAt(s, s.finFront) + s.finTravel + 8);
  const t = clamp((x - hoodFront(s)) / ((next?.front ?? s.rear + 80) - hoodFront(s)), 0, 1);
  return lerp(lip + 3, (next?.outerFront ?? s.outerRear) + 1.4, ease(t));
}

/** Outer surface separating the spent core air from the outer inlet stream. */
export function collectorRadius(s: StackStage, x: number) {
  const next = STAGES[s.index], end = next?.front ?? s.rear + 85;
  return lerp(s.outerRear + .3, next ? next.innerFront - .2 : .64 * s.outerRear,
    ease(clamp((x - s.rear) / (end - s.rear), 0, 1)));
}

function polar(x: number, r: number, a: number) {
  return new V(x, r * Math.cos(a), r * Math.sin(a));
}

type XY = [number, number];
type Facets = number[];
function tri(vertices: Facets, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) {
  vertices.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
}
function geometry(vertices: Facets) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  g.computeVertexNormals();
  return g;
}

// Side faces of each cell are individual flat radial plates. Profiles may
// include a notch for a slide so the retracted blade occupies a real pocket.
function slab(vertices: Facets, polygon: XY[], a: number, b: number) {
  const low = polygon.map(([x, r]) => polar(x, r, a));
  const high = polygon.map(([x, r]) => polar(x, r, b));
  const p = polygon.map(([x, r]) => new THREE.Vector2(x, r));
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(p, [])) {
    tri(vertices, low[k], low[j], low[i]);
    tri(vertices, high[i], high[j], high[k]);
  }
  for (let i = 0; i < p.length; i++) {
    const j = (i + 1) % p.length;
    tri(vertices, low[i], low[j], high[j]);
    tri(vertices, low[i], high[j], high[i]);
  }
}

function wall(a: number, b: number, lo: (x: number) => number, hi: (x: number) => number): XY[] {
  return [[a, lo(a)], [b, lo(b)], [b, hi(b)], [a, hi(a)]];
}

function metal(color: string, metalness: number, roughness: number) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness });
}

function makeMaterials() {
  const hood = metal('#8fa7b3', .40, .38);
  hood.transparent = true;
  hood.opacity = .27;
  hood.depthWrite = false;
  return {
    graphite: metal('#36454a', .34, .57), plate: metal('#65767b', .56, .40),
    membrane: metal('#4a9191', .23, .52), fin: metal('#cf854b', .70, .36),
    guide: metal('#cdd8db', .69, .34), retainer: metal('#647980', .68, .38),
    hood, collector: metal('#7a8e97', .56, .43), lip: metal('#a6bac3', .65, .34),
    air: metal('#168bca', .4, .34), wet: metal('#75b7c6', .36, .36),
    h2: metal('#239b65', .35, .34), ret: metal('#a2d4b4', .32, .36),
  };
}
type Materials = ReturnType<typeof makeMaterials>;
type Layer = 'stacks' | 'hood' | 'pipes';
type Layers = Record<Layer, boolean>;
type Focus = 'all' | 'pair' | 'first';

function newGroup(parent: THREE.Object3D, name: string) {
  const g = new THREE.Group();
  g.name = name;
  parent.add(g);
  return g;
}

type Batch = { mesh: THREE.InstancedMesh; s: StackStage; moving: boolean };
function updateBatch({ mesh, s, moving }: Batch, travel: number) {
  const matrix = new THREE.Matrix4();
  for (let k = 0; k < s.count; k++) {
    const i = (k + s.count / 2) % s.count;
    const a = angleForCell(s, i);
    matrix.makeRotationX(a);
    if (moving) matrix.setPosition(0, s.finTravel * travel * Math.cos(a), s.finTravel * travel * Math.sin(a));
    mesh.setMatrixAt(k, matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

function addCellBank(parent: THREE.Group, s: StackStage, m: Materials, batches: Batch[]) {
  const carbon: Facets = [], plate: Facets = [], membranes: Facets = [], rails: Facets = [], fins: Facets = [];
  const p = TAU / s.count;
  const inner = (x: number) => radiusAt(s, x, 'inner');
  const outer = (x: number) => radiusAt(s, x, 'outer');
  const f = s.finFront, r = s.finRear, f0 = f - 1.8, r0 = r + 1.8;
  const well = (x: number) => outer(x) - s.finTravel - 6;
  const full = wall(s.front, s.rear, inner, outer);
  // The slot is in the dry peripheral edge on one plate side. Both cell
  // faces retain their full planform around the slot.
  slab(carbon, full, -.349 * p, -.134 * p);
  slab(membranes, full, -.134 * p, -.09 * p);
  slab(plate, full, .19 * p, .349 * p);
  const pocket: XY[] = [[s.front, inner(s.front)], [s.rear, inner(s.rear)],
    [s.rear, outer(s.rear)], [r0, outer(r0)], [r0, well(r0)],
    [f0, well(f0)], [f0, outer(f0)], [s.front, outer(s.front)]];
  slab(plate, pocket, -.09 * p, .19 * p);
  const faces = wall(f0, r0, well, x => outer(x) - .18);
  slab(rails, faces, -.09 * p, -.037 * p);
  slab(rails, faces, .147 * p, .19 * p);
  const blade: XY[] = [[f, well(f) + .7], [r, well(r) + .7],
    [r, outer(r) - 2.4], [r - 2.7, outer(r - 2.7) - .65],
    [f + 2.7, outer(f + 2.7) - .65], [f, outer(f) - 2.4]];
  slab(fins, blade, .005 * p, .105 * p);

  for (const [label, vertices, mat, moving] of [
    ['石墨侧板', carbon, m.graphite, false], ['单极板与干边槽底', plate, m.plate, false],
    ['膜电极', membranes, m.membrane, false], ['固定导槽', rails, m.guide, false],
    ['径向活动翅片', fins, m.fin, true],
  ] as const) {
    const mesh = new THREE.InstancedMesh(geometry(vertices), mat, s.count);
    mesh.name = `第${s.index}级 · ${label}`;
    mesh.frustumCulled = false;
    if (moving) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    parent.add(mesh);
    const batch = { mesh, s, moving };
    updateBatch(batch, 0);
    batches.push(batch);
  }
}

// Closed, thin shell sector. The optional aperture is split at exact angular
// and axial boundaries rather than drawing a pipe through a continuous wall.
function shellSector(parent: THREE.Group, name: string, x0: number, x1: number,
  inner: (x: number) => number, thickness: number, a0: number, a1: number,
  mat: THREE.Material, stepsX: number) {
  const n = Math.max(2, Math.ceil((a1 - a0) * 20));
  const pos: number[] = [], ix: number[] = [];
  const at = (i: number, j: number, side: number) => ((i * (n + 1) + j) * 2 + side);
  const quad = (a: number, b: number, c: number, d: number) => ix.push(a, b, c, a, c, d);
  for (let i = 0; i <= stepsX; i++) {
    const x = lerp(x0, x1, i / stepsX);
    for (let j = 0; j <= n; j++) {
      const a = lerp(a0, a1, j / n);
      for (const r of [inner(x), inner(x) + thickness]) pos.push(x, r * Math.cos(a), r * Math.sin(a));
      if (i < stepsX && j < n) {
        for (const side of [0, 1]) {
          const a0 = at(i, j, side), b = at(i + 1, j, side);
          const c = at(i + 1, j + 1, side), d = at(i, j + 1, side);
          if (!side) quad(a0, b, c, d); else quad(a0, d, c, b);
        }
      }
      if (j < n && (i === 0 || i === stepsX)) {
        const a0 = at(i, j, 0), b = at(i, j, 1), c = at(i, j + 1, 1), d = at(i, j + 1, 0);
        if (i === 0) quad(a0, d, c, b); else quad(a0, b, c, d);
      }
    }
    if (i < stepsX) for (const j of [0, n]) {
      const a0 = at(i, j, 0), b = at(i + 1, j, 0), c = at(i + 1, j, 1), d = at(i, j, 1);
      if (!j) quad(a0, d, c, b); else quad(a0, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(ix);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = name;
  parent.add(mesh);
}

type Opening = { x: number; a: number; radius: number };
function shell(back: THREE.Group, near: THREE.Group, name: string, x0: number, x1: number,
  inner: (x: number) => number, thickness: number, mat: THREE.Material,
  opening?: Opening) {
  for (const [g, lo, hi] of [[back, Math.PI, TAU], [near, 0, Math.PI]] as const) {
    const spans = opening && opening.a > lo && opening.a < hi
      ? [[x0, opening.x - opening.radius], [opening.x - opening.radius, opening.x + opening.radius],
          [opening.x + opening.radius, x1]]
      : [[x0, x1]];
    for (const [i, [a, b]] of spans.entries()) {
      const excluded = opening && spans.length === 3 && i === 1;
      const delta = opening ? Math.asin(opening.radius / inner(opening.x)) : 0;
      const arcs = excluded && opening
        ? [[lo, opening.a - delta], [opening.a + delta, hi]] : [[lo, hi]];
      for (const [start, end] of arcs) shellSector(g, name, a, b, inner, thickness,
        start, end, mat, Math.max(1, Math.ceil((b - a) / 10)));
    }
  }
}

function meshPart(parent: THREE.Group, geom: THREE.BufferGeometry, mat: THREE.Material,
  name: string, position?: THREE.Vector3) {
  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = name;
  if (position) mesh.position.copy(position);
  parent.add(mesh);
  return mesh;
}

function segment(parent: THREE.Group, name: string, p: THREE.Vector3, q: THREE.Vector3,
  radius: number, mat: THREE.Material, endRadius = radius) {
  const v = q.clone().sub(p);
  const geom = new THREE.CylinderGeometry(endRadius, radius, v.length(), radius > 8 ? 32 : 12, 1);
  const mesh = meshPart(parent, geom, mat, name, p.clone().lerp(q, .5));
  mesh.quaternion.setFromUnitVectors(new V(0, 1, 0), v.normalize());
}

function run(parent: THREE.Group, name: string, points: THREE.Vector3[], r: number, mat: THREE.Material) {
  if (points.length < 2) return;
  const path = new THREE.CurvePath<THREE.Vector3>();
  let p = points[0];
  for (let i = 1; i < points.length - 1; i++) {
    const c = points[i], before = points[i - 1], after = points[i + 1];
    const trim = Math.min(5, before.distanceTo(c) * .25, c.distanceTo(after) * .25);
    const a = c.clone().addScaledVector(before.clone().sub(c).normalize(), trim);
    const b = c.clone().addScaledVector(after.clone().sub(c).normalize(), trim);
    path.add(new THREE.LineCurve3(p, a));
    path.add(new THREE.QuadraticBezierCurve3(a, c, b));
    p = b;
  }
  path.add(new THREE.LineCurve3(p, points[points.length - 1]));
  meshPart(parent, new THREE.TubeGeometry(path, Math.max(18, points.length * 9), r, 9, false), mat, name);
}

const sideX = STAGES[1].rear + 40;
const sideAngle = Math.PI / 2;
const feedAngle = .21 * Math.PI;
const wetAngle = .83 * Math.PI;
const retAngle = 1.28 * Math.PI;
const airAng = 1.74 * Math.PI;

function addShrouds(s: StackStage, back: THREE.Group, near: THREE.Group, m: Materials) {
  const next = STAGES[s.index];
  const opening = s.index === 2 ? { x: sideX, a: sideAngle, radius: 5.15 } : undefined;
  if (next) {
    const rf = (x: number) => inletHoodRadius(s, x);
    const start = hoodFront(s);
    shell(back, near, '固定进气罩', start, next.front - .8, rf, 1.25, m.hood, opening);
    shell(back, near, '前缘卷边', start - .6, start + 2.8, x => rf(x) + 1.25, 1.5, m.lip);
    shell(back, near, '罩口后缘', next.front - 3.2, next.front - .6, x => rf(x) + 1.25, 1, m.lip);
  }
  const end = next?.front ?? s.rear + 85;
  const rc = (x: number) => collectorRadius(s, x) - 1.15;
  shell(back, near, next ? '级间排气导流罩' : '末级排气尾罩', s.rear + .2, end - .25,
    rc, 1.15, m.collector, opening);
}

function addTailSeparators(parent: THREE.Group, s: StackStage, m: Materials) {
  const tail = s.rear;
  // Each half of the tail retains its own wet inlet, vessel, sump and drain.
  // The dry-gas ports continue separately to the outlet and recycle line.
  for (const unit of [
    { label: '阴极', start: 58, end: 86, y: 20, z: 41, body: 13.5, gas: m.wet,
      tube: 3.1, entry: polar(tail + 26, 22.6, wetAngle), drainEnd: 118 },
    { label: '阳极', start: 50, end: 74, y: -24, z: -40, body: 11, gas: m.ret,
      tube: 2.1, entry: polar(tail + 21, 22.8, retAngle), drainEnd: 113 },
  ]) {
    const { label, start, end, y, z, body, gas, tube, entry } = unit;
    const p = (offset: number, dy = 0) => new V(tail + offset, y + dy, z);
    const mid = (start + end) / 2;
    const unitGroup = newGroup(parent, label + '气水分离与排水');
    run(unitGroup, label + '湿气接管', [entry, entry.clone().add(new V(4, 0, 0)),
      p(start - 9), p(start)], tube, gas);
    segment(unitGroup, label + '分离器前盖', p(start), p(start + 3.5), tube + 1.7, m.guide, body);
    segment(unitGroup, label + '气水分离器', p(start + 3.5), p(end - 3.5), body, m.collector);
    segment(unitGroup, label + '分离器后盖', p(end - 3.5), p(end), body, m.guide, tube + 1.7);
    const cup = mid + 1;
    segment(unitGroup, label + '集水杯', p(cup, -body + .6), p(cup, -body - 7), 4.5, m.guide, 3.6);
    segment(unitGroup, label + '排水阀', p(cup, -body - 7), p(cup, -body - 11), 3.7, m.retainer);
    const drainY = -body - 19;
    run(unitGroup, label + '独立排水管', [p(cup, -body - 11), p(cup, drainY),
      p(cup + 9, drainY), p(unit.drainEnd, drainY)], 1.7, m.guide);
    if (label === '阴极') {
      run(unitGroup, '干燥阴极尾气出口', [p(end), p(118)], tube, gas);
    } else {
      const pumpRear = new V(tail + 72, 25, -36);
      const pumpFront = pumpRear.clone().add(new V(-12, 0, 0));
      run(unitGroup, '分离后回氢', [p(end), p(end + 12),
        new V(tail + end + 12, 25, -36), pumpRear], tube, gas);
      segment(unitGroup, '回氢循环泵', pumpRear, pumpFront, 6.4, m.retainer);
      const branchEnd = polar(tail + 9.3, 23.7, feedAngle);
      run(unitGroup, '循环氢接回供氢分支', [pumpFront, new V(tail + 42, 25, -36),
        new V(tail + 24, 35, -3), branchEnd.clone().add(new V(5, 0, 0)), branchEnd], 2.1, m.h2);
    }
  }
}

function addPipework(s: StackStage, parent: THREE.Group, m: Materials) {
  const last = s.index === STAGES.length;
  const left = s.index === 1 ? 754 : s.front - 40;
  const right = s.rear + 40;
  // All four headers fit the minimum stage-1 bore. Connections enter their
  // exposed interfaces on the bore edge. No connection crosses the cell pack.
  if (s.index === 1) segment(parent, '空气入口缩径', polar(740, 0, 0), polar(754, 0, 0), 18, m.air, 12.5);
  const airPort = s.front + (s.index === 1 ? 60 : 13);
  segment(parent, '阴极空气主管', polar(left, 0, 0), polar(last ? airPort + 4 : right, 0, 0), 12.5, m.air);
  // Branch ends are seated against the appropriate inner radial face.
  const portAngle = (angle: number) => angleForCell(s, Math.round(angle / TAU * s.count));
  const inletAng = portAngle(airAng);
  run(parent, '阴极进气口', [polar(airPort, 12.5, inletAng), polar(airPort, radiusAt(s, airPort, 'inner'), inletAng)], 2.9, m.air);

  const wetPort = s.rear - 18;
  const wetA = portAngle(wetAngle);
  const wetLeft = s.index === 1 ? wetPort : left;
  segment(parent, '阴极湿尾气主管', polar(wetLeft, 22.6, wetAngle), polar(last ? s.rear + 26 : right, 22.6, wetAngle), 3.1, m.wet);
  run(parent, '阴极排气口', [polar(wetPort, 22.6, wetAngle), polar(wetPort, 28, wetA),
    polar(wetPort, radiusAt(s, wetPort, 'inner'), wetA)], 2.0, m.wet);

  const returnPort = s.front + (s.index === 1 ? 63 : 10);
  segment(parent, '回氢总管', polar(s.index === 1 ? returnPort : left, 22.8, retAngle),
    polar(last ? s.rear + 21 : right, 22.8, retAngle), 2.1, m.ret);
  const returnA = portAngle(retAngle);
  run(parent, '内侧回氢接口', [polar(returnPort, 22.8, retAngle), polar(returnPort, 29, returnA),
    polar(returnPort, radiusAt(s, returnPort, 'inner'), returnA)], 1.8, m.ret);

  const coilStart = s.rear + 7;
  const feedLeft = s.index === 1 ? coilStart : left;
  segment(parent, s.index <= 2 ? '一二级供氢分支' : '三至五级供氢分支',
    polar(feedLeft, 23.7, feedAngle), polar(last ? coilStart + 2.3 : right, 23.7, feedAngle), 2.55, m.h2);
  // A single loop behind each pack continues into the aft inner edge.
  const coilR = s.innerRear + .61 * (s.outerRear - s.innerRear);
  const bendAng = feedAngle - .18;
  run(parent, '后端环绕供氢支管', [polar(coilStart, 23.7, feedAngle),
    polar(coilStart, coilR - 5, feedAngle), polar(coilStart, coilR, feedAngle)], 1.95, m.h2);
  const spiral = new THREE.CatmullRomCurve3(Array.from({ length: 97 }, (_, i) => {
    const t = i / 96;
    return polar(coilStart + t * 5, coilR, feedAngle + (TAU - .18) * t);
  }));
  meshPart(parent, new THREE.TubeGeometry(spiral, 112, 1.95, 8, false), m.h2, '电堆后端环绕管');
  const feedX = s.rear - 6, seatA = portAngle(bendAng);
  const low = s.innerRear - 5.5;
  run(parent, '后端内侧进氢接口', [polar(coilStart + 5, coilR, bendAng),
    polar(coilStart + 5, low, seatA), polar(feedX, low, seatA),
    polar(feedX, radiusAt(s, feedX, 'inner'), seatA)], 1.95, m.h2);

  if (s.index === 2) {
    const ro = inletHoodRadius(s, sideX), rc = collectorRadius(s, sideX);
    const y = 23.7 * Math.cos(feedAngle), z = 23.7 * Math.sin(feedAngle);
    run(parent, '侧进氢接头', [polar(sideX, ro + 20, sideAngle), polar(sideX, z + 15, sideAngle),
      new V(sideX, y, z)], 3.0, m.h2);
    // Both sleeves have a bore. Their annular lips cover the rim of the
    // matching shell openings around the radial feed.
    for (const r of [ro + .6, rc - .2]) {
      const lip = new THREE.TorusGeometry(5.4, 1.05, 8, 32);
      meshPart(parent, lip, m.retainer, '穿罩隔套', polar(sideX, r + 1, sideAngle));
    }
    const nipple = new THREE.TorusGeometry(3.65, .65, 8, 24);
    meshPart(parent, nipple, m.h2, '供氢接嘴', polar(sideX, ro + 20, sideAngle));
  }
  if (last) addTailSeparators(parent, s, m);
}

export function createStacks() {
  const group = new THREE.Group(), materials = makeMaterials();
  group.name = '五级周向电堆';
  const batches: Batch[] = [];
  const layers: Layers = { stacks: true, hood: true, pipes: true };
  const stations = STAGES.map(s => {
    const cells = newGroup(group, `第${s.index}级电堆`);
    cells.userData.layer = 'stacks';
    const pipe = newGroup(group, `第${s.index}级管路`);
    pipe.userData.layer = 'pipes';
    const casing = newGroup(group, `第${s.index}级后方导流结构`);
    casing.userData.layer = 'hood';
    const farCells = newGroup(cells, '远侧边环'), nearCells = newGroup(cells, '近侧边环');
    const far = newGroup(casing, '远侧流道'), near = newGroup(casing, '近侧流道');
    addCellBank(cells, s, materials, batches);
    const edgeRadius = (x: number) => radiusAt(s, x);
    for (const [x0, x1] of [[s.front + 1.5, s.front + 4], [s.rear - 4, s.rear - 1.5]]) {
      shell(farCells, nearCells, '外缘封边', x0, x1, edgeRadius, .65, materials.retainer);
      shell(farCells, nearCells, '内缘封边', x0, x1, x => radiusAt(s, x, 'inner') - .6, .6, materials.guide);
    }
    addShrouds(s, far, near, materials);
    addPipework(s, pipe, materials);
    return { s, cells, pipe, casing, nearCells, near };
  });
  let section = false, focus: Focus = 'all';
  function refresh() {
    const max = focus === 'all' ? STAGES.length : focus === 'pair' ? 2 : 1;
    for (const { s, cells, pipe, casing, nearCells, near } of stations) {
      cells.visible = s.index <= max && layers.stacks;
      pipe.visible = s.index <= max && layers.pipes;
      casing.visible = (focus === 'all' || s.index < max) && layers.hood;
      nearCells.visible = near.visible = !section;
    }
    batches.forEach(({ mesh, s }) => { mesh.count = section ? s.count / 2 : s.count; });
  }
  function setTravel(t: number) {
    const travel = clamp(t, 0, 1);
    for (const batch of batches) if (batch.moving) updateBatch(batch, travel);
  }
  function setLayers(state: Partial<Layers>) { Object.assign(layers, state); refresh(); }
  function setSection(half: boolean) { section = half; refresh(); }
  function setFocus(mode: Focus) { focus = mode; refresh(); }
  return { group, setTravel, setSection, setFocus, setLayers };
}
