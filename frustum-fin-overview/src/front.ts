import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createFirstInlet } from './firstInlet';
import { createMotorCooling } from './motorCooling';

type Profile = { x:number; outer:number; inner:number }[];
type FrontLayers = { nacelle:boolean; compressorCase:boolean; firstHood:boolean; cooling:boolean };
const TAU = 2 * Math.PI;
const sectionPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
const finCount = 28;
const finStart = 461;
const finLength = 222;

export function coneFinHeightAt(x:number) {
  const t = THREE.MathUtils.clamp((x - finStart) / finLength, 0, 1);
  const crown = Math.sin(Math.PI * t) ** 2;
  return 22 * crown * (1.45 - .45 * crown);
}

export function coneRadiusAt(x:number) {
  const t = THREE.MathUtils.clamp((x - 438) / 302, 0, 1);
  return 156 - 138 * t * t * (3 - 2 * t);
}

// Axial sections include the exposed material thickness at both cut edges.
function shellGeometry(profile:Profile, half:boolean) {
  const geometry = new THREE.BufferGeometry();
  const points:number[] = [];
  const faces:number[] = [];
  const sides = half ? 64 : 128;
  const thetaStart = half ? Math.PI : 0;
  const angleAt = (i:number) => thetaStart + (half ? Math.PI : TAU) * i / sides;
  const point = (x:number, r:number, theta:number) => {
    points.push(x, r * Math.cos(theta), r * Math.sin(theta));
    return points.length / 3 - 1;
  };
  function quad(a:number, b:number, c:number, d:number) {
    faces.push(a, b, c, a, c, d);
  }
  for (const side of ['outer', 'inner'] as const) {
    const base = points.length / 3;
    for (const station of profile) {
      for (let i = 0; i <= sides; i++) point(station.x, station[side], angleAt(i));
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

// Air flows along the axial grooves; each blade root follows the same sampled
// meridian as the new casing. The bevelled crown fades into both end lands.
function finGeometry() {
  const points:number[] = [];
  const faces:number[] = [];
  const segments = 56;
  // Individual strips keep the bevel highlights distinct from the blade walls.
  const profile = [[0, -1], [.08, -.70], [.88, -.49], [1, -.28],
    [1, .28], [.88, .49], [.08, .70], [0, 1]];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const x = finStart + finLength * t;
    const r = coneRadiusAt(x);
    const height = coneFinHeightAt(x);
    const halfWidth = .88 + 1.15 * Math.sin(Math.PI * t);
    for (let side = 0; side < profile.length; side++) {
      const first = points.length / 3;
      for (const j of [side, (side + 1) % profile.length]) {
        const [h,w] = profile[j];
        const radius = r + h * height;
        const angle = w * halfWidth / radius;
        points.push(x, radius * Math.cos(angle), radius * Math.sin(angle));
      }
      if (i > 0) {
        const prev = first - profile.length * 2;
        faces.push(prev, prev + 1, first + 1, prev, first + 1, first);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

export async function createFront() {
  const sourceURL = new URL('./assets/front.glb?v=rib-coolant-passages', document.baseURI);
  const gltf = await new GLTFLoader().loadAsync(sourceURL.href);
  const group = new THREE.Group();
  group.name = '风扇、电机与双级压气机';
  group.add(gltf.scene);

  const metal = (color:string, metalness:number, roughness:number) =>
    new THREE.MeshStandardMaterial({color, metalness, roughness, side:THREE.DoubleSide});
  const skin = metal('#4b6673', .56, .32);
  const caseMetal = metal('#bb9554', .66, .32);
  const finMetal = metal('#cda767', .59, .31);
  const bonding = metal('#bb8e62', .65, .34);

  const nacelleParts:THREE.Object3D[] = [];
  const cutMaterials:THREE.Material[] = [];
  gltf.scene.traverse(part => {
    if (!(part instanceof THREE.Mesh)) return;
    const id = String(part.userData.id ?? part.name);
    const isNacelle = part.userData.group === 'outerShell';
    if (isNacelle) nacelleParts.push(part);

    // Use individual materials here. The source GLB shares several metals
    // between the rotors and their enclosing shells.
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
    if (isNacelle || id === 'stator-support' || id === 'fan-stators') cutMaterials.push(mat);
  });

  const cone = Array.from({length:83}, (_, i) => {
    const t = i / 82;
    const blend = t * t * (3 - 2 * t);
    const x = 438 + 302 * t;
    return {x, outer:coneRadiusAt(x), inner:153 - 139 * blend};
  });
  // The short intake and transition lands surround the vented end caps.
  // The gold finned barrel between them is directly exposed to the air.
  const inletLand = [{x:210, outer:156, inner:153}, {x:264, outer:156, inner:153}];
  const outletLand = [{x:419, outer:156, inner:153}, {x:438, outer:156, inner:153}];
  const interfaceRing = [
    {x:426, outer:153, inner:150}, {x:432, outer:153, inner:150},
  ];
  const seam = [
    {x:435.5, outer:156.15, inner:156}, {x:436.5, outer:157.25, inner:156},
    {x:437.6, outer:157.25, inner:156}, {x:438, outer:156.15, inner:156},
  ];
  const full = new THREE.Group();
  const section = new THREE.Group();
  const compressorNodes:THREE.Object3D[] = [];
  for (const isSection of [false, true]) {
    const shellGroup = isSection ? section : full;
    for (const [name, profile, material] of [
      ['贴身进气内壁前段', inletLand, skin], ['贴身进气内壁后段', outletLand, skin],
      ['主电机导热接合面', interfaceRing, bonding],
      ['电机至锥壳接缝', seam, bonding], ['压气机收缩锥壳', cone, caseMetal],
    ] as const) {
      const part = new THREE.Mesh(shellGeometry(profile, isSection), material);
      part.name = name;
      shellGroup.add(part);
      if (name === '压气机收缩锥壳' || name === '电机至锥壳接缝') compressorNodes.push(part);
    }
  }
  group.add(full, section);
  const inlet = createFirstInlet(), cooling = createMotorCooling();
  group.add(inlet.group, cooling.group);

  const fins = new THREE.InstancedMesh(finGeometry(), finMetal, finCount);
  fins.name = '锥壳轴向固定翅片';
  for (let i = 0; i < finCount; i++) {
    fins.setMatrixAt(i, new THREE.Matrix4().makeRotationX(TAU * (i + .5) / finCount));
  }
  fins.instanceMatrix.needsUpdate = true;
  group.add(fins);
  compressorNodes.push(fins);
  cutMaterials.push(finMetal);

  function setSection(half:boolean) {
    full.visible = !half;
    section.visible = half;
    inlet.setSection(half);
    cooling.setSection(half);
    for (const material of cutMaterials) {
      material.clippingPlanes = half ? [sectionPlane] : null;
      material.needsUpdate = true;
    }
  }
  function setLayers({nacelle, compressorCase, firstHood, cooling:showCooling}:FrontLayers) {
    inlet.group.visible = firstHood;
    cooling.group.visible = showCooling;
    for (const part of nacelleParts) part.visible = nacelle;
    for (const part of compressorNodes) part.visible = compressorCase;
  }

  setSection(false);
  return {group, setSection, setLayers, setCoolingMode:cooling.setMode};
}
