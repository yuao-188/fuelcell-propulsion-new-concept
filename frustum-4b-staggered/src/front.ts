import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

type Profile = { x: number; outer: number; inner: number }[];
type FrontLayers = { nacelle: boolean; compressorCase: boolean };
const TAU = 2 * Math.PI;
const sectionPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);

// Reuse the original radial clearances. The compressor cartridge occupies the
// linear part of this map, while the empty lead-in and exit take most of the
// shortening. Both quadratic transitions match the slope of the cartridge.
const axialScale = .84;
const cartridgeStart = 485, cartridgeEnd = 612;
const offset = 464 - axialScale * cartridgeStart;
function station(x: number) {
  const linear = (u:number) => offset + u * axialScale;
  if (x < cartridgeStart) {
    const q = (cartridgeStart - x) / (cartridgeStart - 438);
    return linear(x) + (438 - linear(438)) * q*q;
  }
  if (x > cartridgeEnd) {
    const q = (x - cartridgeEnd) / (740 - cartridgeEnd);
    return linear(x) + (654 - linear(740)) * q*q;
  }
  return linear(x);
}

// Axisymmetric casing from x = 438 to the new reaction air tube at x = 654.
function cone(t: number) {
  const u = t * t * (3 - 2 * t);
  return { x: station(438 + 302 * t), outer: 156 - 138 * u, inner: 153 - 139 * u };
}

// Each lip and each section face has independent vertices for crisp cut edges.
function shellGeometry(profile: Profile, half: boolean) {
  const geometry = new THREE.BufferGeometry();
  const points: number[] = [], faces: number[] = [];
  const sides = half ? 80 : 160;
  const angleAt = (i: number) => (half ? Math.PI : 0) + TAU * i / 160;
  const point = (x: number, r: number, a: number) => {
    points.push(x, r * Math.cos(a), r * Math.sin(a));
  };
  function quad(a: number, b: number, c: number, d: number) {
    faces.push(a, b, c, a, c, d);
  }
  for (const side of ['outer', 'inner'] as const) {
    const base = points.length / 3;
    for (const p of profile) {
      for (let i = 0; i <= sides; i++) point(p.x, p[side], angleAt(i));
    }
    for (let j = 1; j < profile.length; j++) {
      for (let i = 0; i < sides; i++) {
        const a = base + (j - 1) * (sides + 1) + i;
        const c = a + sides + 2;
        if (side === 'outer') quad(a, a + 1, c, c - 1);
        else quad(a, c - 1, c, a + 1);
      }
    }
  }
  for (const end of [0, profile.length - 1]) {
    const p = profile[end];
    const base = points.length / 3;
    for (let i = 0; i <= sides; i++) {
      point(p.x, p.inner, angleAt(i));
      point(p.x, p.outer, angleAt(i));
    }
    for (let i = 0; i < sides; i++) {
      const a = base + i * 2;
      if (end === 0) quad(a, a + 2, a + 3, a + 1);
      else quad(a, a + 1, a + 3, a + 2);
    }
  }
  if (half) {
    for (const theta of [Math.PI, TAU]) {
      const base = points.length / 3;
      for (const p of profile) {
        point(p.x, p.inner, theta);
        point(p.x, p.outer, theta);
      }
      for (let j = 0; j + 1 < profile.length; j++) {
        const a = base + j * 2;
        if (theta === Math.PI) quad(a, a + 1, a + 3, a + 2);
        else quad(a, a + 2, a + 3, a + 1);
      }
    }
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  return geometry;
}

// Capture the bearing support to the taper immediately aft of the diffuser.
// The mating faces use the same axial stations as the 242-segment cone.
const supportSeat: Profile = Array.from({length: 17}, (_, k) => {
  const p = cone((123 + k) / 242);
  const depth = [0.2, 1.45, 2.1][Math.min(2, k, 16 - k)];
  return {x:p.x, outer:p.inner, inner:p.inner - depth};
});

function bearingStrut() {
  const data: number[] = [], triangles: number[] = [];
  const count = 64;
  for (let i = 0; i <= count; i++) {
    // Rounded leading edge, thinner trailing edge and cylindrical root.
    const t = TAU * i / count, u = .5 - .5 * Math.cos(t);
    const x = station(595.2 + 12.6 * u);
    const z = 2.1 * Math.sin(t) * (1.25 - .62*u);
    const j = supportSeat.findIndex(p => p.x >= x);
    const a = supportSeat[j-1], b = supportSeat[j];
    const tip = THREE.MathUtils.lerp(a.inner, b.inner, (x - a.x) / (b.x - a.x));
    for(const r of [15.4, tip]) data.push(x, Math.sqrt(r*r-z*z), z);
    const k = 2*i;
    if(i) triangles.push(k-2,k-1,k,k,k-1,k+1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(data, 3));
  geo.setIndex(triangles);
  geo.computeVertexNormals();
  return geo;
}

function addSingleStageShaft(group: THREE.Group, cutMaterials: THREE.Material[]) {
  const alloy = (color: string, roughness=.29) => {
    const mat = new THREE.MeshStandardMaterial({color, roughness, metalness:.72, side:THREE.DoubleSide});
    mat.userData.keepColor = true;
    return mat;
  };
  const steel = alloy('#c1d0d7'), housing = alloy('#6d8796',.35), brass = alloy('#c29656');
  const seal = alloy('#304757',.45), shaft = new THREE.Group();
  shaft.name = '单级增压传动与后支承';
  group.add(shaft);
  function turned(name: string, material: THREE.MeshStandardMaterial, stations: [number,number][], bore=0) {
    const profile = stations.map(([x,outer]) => ({x:station(x),outer,inner:bore}));
    const part = new THREE.Mesh(shellGeometry(profile,false),material);
    part.name = name;
    shaft.add(part);
  }
  // Match both tapered bores. A single linear taper would clip the eye of
  // the retained wheel. The rear journal ends inside the bearing cartridge.
  turned('单级压气机短轴',steel,[
    [488.667,8.54],[489.267,8.529],[512.829,8.188],[522.095,8.082],
    [565.429,7.74],[568.6,6.2],[604.6,6.2],[605.2,5.6]
  ]);
  turned('叶轮后压紧环',brass,[[565.44,10.3],[567.4,10.3],[568.7,9],[570.4,9],[571.2,8]],7.75);
  turned('轴肩衬套',steel,[[568.7,7.75],[571.2,7.75],[572.2,6.9]],6.2);
  turned('后轴承内圈',steel,[[591.5,7.7],[592.1,8.3],[604,8.3]],6.21);
  turned('后轴承密封环',seal,[[592.25,11.2],[603.8,11.2]],8.31);
  turned('后轴承外圈',brass,[[592,12.35],[604,12.35]],11.2);
  turned('后轴承座',housing,[[591.8,13.9],[593.3,15.4],[608.5,15.4],[609.8,14.6]],12.35);
  turned('轴承后封盖',steel,[[609.8,14.6],[611.4,14.6],[612.1,14.1]]);
  turned('轴承整流帽',housing,[[612.1,14.1],[614,13.8],[618,12.6],[623,10.2],[629,6.3],[635,1.8],[636,.35]]);
  const arm = bearingStrut(), titanium = alloy('#9aafba',.33);
  titanium.clipShadows = true;
  cutMaterials.push(titanium);
  for(let k=0;k<3;k++){
    const support = new THREE.Mesh(arm,titanium);
    support.rotation.x = Math.PI/2 + TAU*k/3;
    support.name = '后轴承流线支臂 ' + (k+1);
    shaft.add(support);
  }
}

export async function createFront(url = new URL('./assets/front.glb', document.baseURI).href) {
  const gltf = await new GLTFLoader().loadAsync(url);
  const group = new THREE.Group();
  group.name = '风扇、主电机与单级离心压气机';
  group.add(gltf.scene);

  // This GLB is also used by earlier models. Prune the actual scene nodes
  // here so a layer toggle cannot bring back the old second stage or shaft.
  const removed = new Set([
    'compressor-rotor-2','compressor-diffuser-2','compressor-common-shaft',
    'compressor-rear-bearing-support','compressor-rear-bearing-inner-race',
  ]);
  const nacelleParts: THREE.Object3D[] = [];
  const cutMaterials: THREE.Material[] = [];
  const imported = new Set<THREE.Material>();
  const discard: THREE.Mesh[] = [];
  gltf.scene.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return;
    const id = String(part.userData.id ?? part.name);
    imported.add(part.material);
    if (removed.has(id)) { discard.push(part); return; }
    // Original compressor meshes use absolute millimetre positions with
    // identity transforms. Leave the fan and the main motor untouched.
    if (id.startsWith('compressor-')) {
      part.scale.x = axialScale;
      part.position.x = offset;
    }
    const isNacelle = part.userData.group === 'outerShell';
    if (isNacelle) nacelleParts.push(part);
    // Unshare materials so the casing can be cut independently of the rotor.
    const mat = (part.material as THREE.MeshStandardMaterial).clone();
    if (id === 'main-motor') {
      mat.color.set('#b8914b');
      mat.metalness = .52;
      mat.roughness = .36;
    }
    if (id === 'outer-shell' || id === 'outer-shell-rims') {
      mat.color.set(id === 'outer-shell' ? '#bdc7ce' : '#d3dae0');
      mat.roughness = .32;
    }
    mat.envMapIntensity = .85;
    part.material = mat;
    if (isNacelle || id === 'stator-support' || id === 'fan-stators') {
      mat.clipShadows = true;
      cutMaterials.push(mat);
    }
  });
  discard.forEach(part => { part.removeFromParent(); part.geometry.dispose(); });
  imported.forEach(m => m.dispose());
  addSingleStageShaft(group,cutMaterials);

  const metal = (color: string, metalness: number, roughness: number) =>
    new THREE.MeshStandardMaterial({color, metalness, roughness, side: THREE.DoubleSide});
  const skin = metal('#4b6673', .56, .32);
  const caseMetal = metal('#bb9554', .66, .32);
  const bonding = metal('#bb8e62', .65, .34);
  const sleeve = (a: number, b: number, outer: number, inner: number) =>
    [{x:a, outer, inner}, {x:b, outer, inner}];
  const profiles: [string, Profile, THREE.MeshStandardMaterial, boolean][] = [
    ['贴身进气内壁前段', sleeve(210,264,156,153), skin, false],
    ['前端盖接合面', sleeve(254,259,153,150), bonding, false],
    ['贴身进气内壁后段', sleeve(419,438,156,153), skin, false],
    ['后端盖接合面', sleeve(423,430,153,150), bonding, false],
    ['电机至锥壳接缝', [
      {x:435.5, outer:156.15, inner:156}, {x:436.5, outer:157.25, inner:156},
      {x:437.6, outer:157.25, inner:156}, {x:438, outer:156.15, inner:156},
    ], bonding, true],
    ['压气机收缩锥壳', Array.from({length:243}, (_, i) => cone(i / 242)), caseMetal, true],
    ['单级增压后支承安装环', supportSeat, skin, false],
  ];
  const full = new THREE.Group(), section = new THREE.Group();
  const compressorNodes: THREE.Object3D[] = [];
  for (const isSection of [false, true]) {
    const shellGroup = isSection ? section : full;
    for (const [name, profile, material, compressor] of profiles) {
      const part = new THREE.Mesh(shellGeometry(profile, isSection), material);
      part.name = name;
      shellGroup.add(part);
      if (compressor) compressorNodes.push(part);
    }
  }
  group.add(full, section);
  let clipped = false;
  section.visible = false;
  function setSection(half: boolean) {
    if (clipped === half) return;
    clipped = half;
    full.visible = !half;
    section.visible = half;
    for (const material of cutMaterials) {
      material.clippingPlanes = half ? [sectionPlane] : null;
      material.needsUpdate = true;
    }
  }
  function setLayers({nacelle, compressorCase}: FrontLayers) {
    for (const part of nacelleParts) part.visible = nacelle;
    for (const part of compressorNodes) part.visible = compressorCase;
  }
  return {group, setSection, setLayers};
}
