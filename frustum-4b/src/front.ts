import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

type Profile = { x: number; outer: number; inner: number }[];
type FrontLayers = { nacelle: boolean; compressorCase: boolean };
const TAU = 2 * Math.PI;
const sectionPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);

// Both the common-shaft impellers and the diffuser vane edges were generated
// against this exact lumen. The downstream reaction air tube starts at x = 740.
function cone(t: number) {
  const u = t * t * (3 - 2 * t);
  return { x: 438 + 302 * t, outer: 156 - 138 * u, inner: 153 - 139 * u };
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

export async function createFront(url = new URL('./assets/front.glb', document.baseURI).href) {
  const gltf = await new GLTFLoader().loadAsync(url);
  const group = new THREE.Group();
  group.name = '风扇、主电机与共轴双级压气机';
  group.add(gltf.scene);

  const nacelleParts: THREE.Object3D[] = [];
  const cutMaterials: THREE.Material[] = [];
  const imported = new Set<THREE.Material>();
  gltf.scene.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return;
    const id = String(part.userData.id ?? part.name);
    const isNacelle = part.userData.group === 'outerShell';
    if (isNacelle) nacelleParts.push(part);
    // The casing and rotors originally share metal materials. Isolate
    // them so the casing can be cut while retaining both complete wheels.
    imported.add(part.material);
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
  imported.forEach(m => m.dispose());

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

