import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { STAGES } from './stacks';

// Axial stations of the annular wall in model coordinates.
type Station = [x: number, inner: number, outer: number];

function revolvedWall(stations: Station[], half: boolean, startCap: boolean, endCap: boolean) {
  const outer = stations.map(([x, , r]) => new THREE.Vector2(r, x));
  const inner = stations.map(([x, r]) => new THREE.Vector2(r, x)).reverse();
  const span = half ? Math.PI : 2 * Math.PI;
  const runs = [outer, inner];
  if (startCap) runs.push([inner[inner.length-1], outer[0]]);
  if (endCap) runs.push([outer[outer.length-1], inner[0]]);
  const surfaces = runs.map(run => new THREE.LatheGeometry(run, half ? 72 : 144, Math.PI / 2, span));
  const wall = mergeGeometries(surfaces).rotateZ(-Math.PI / 2);
  for (const surface of surfaces) surface.dispose();
  return wall;
}

function cutEdges(stations: Station[]) {
  const positions: number[] = [];
  for (const side of [-1, 1]) {
    for (let i = 1; i < stations.length; i++) {
      const [x0, i0, o0] = stations[i - 1], [x1, i1, o1] = stations[i];
      positions.push(x0,side*i0,0, x1,side*i1,0, x1,side*o1,0,
        x0,side*i0,0, x1,side*o1,0, x0,side*o0,0);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function createFirstInlet() {
  const group = new THREE.Group(), full = new THREE.Group(), section = new THREE.Group();
  group.name = '一级电堆进气导流罩';
  group.add(full, section);
  const skin = new THREE.MeshStandardMaterial({
    color: '#94aaaf', metalness: .38, roughness: .33,
    transparent: true, opacity: .40, depthWrite: false
  });
  const trim = new THREE.MeshStandardMaterial({color: '#a1b2b7', metalness: .67, roughness: .32});
  trim.userData.finish = 'brushed-metal';
  const edge = trim.clone();
  edge.side = THREE.DoubleSide;

  const stage = STAGES[0];
  const lip: Station[] = [
    [398,178.5,178.9], [398.3,177.5,179.9], [399.2,176.85,180.55],
    [401,176.68,180.72], [403,176.72,180.23], [405.4,176.83,179.24], [408,176.85,179.05],
  ];
  const main: Station[] = [];
  const endRadius = stage.outerFront + .9;
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const x = THREE.MathUtils.lerp(408, stage.front - 7, t);
    const inside = THREE.MathUtils.lerp(176.85, endRadius, t*t*(3 - 2*t));
    main.push([x, inside, inside + 2.2]);
  }
  const aft: Station[] = [
    main[main.length-1], [stage.front-5,endRadius,endRadius+2.65],
    [stage.front-3.8,endRadius,endRadius+3], [stage.front-1.1,endRadius,endRadius+3],
    [stage.front,endRadius,endRadius+2.35]
  ];
  for (const [parent, half] of [[full,false],[section,true]] as const) {
    for (const [name, profile, material] of [
      ['一级导流罩进气卷边',lip,trim],
      ['一级导流罩罩身',main,skin],
      ['一级导流罩出口包边',aft,trim]
    ] as const) {
      const mesh = new THREE.Mesh(revolvedWall(profile,half,profile===lip,profile===aft),material);
      mesh.name = name;
      parent.add(mesh);
    }
  }
  const cuts = new THREE.Mesh(cutEdges([...lip, ...main.slice(1), ...aft.slice(1)]), edge);
  cuts.name = '一级导流罩剖切边';
  section.add(cuts);
  function setSection(half: boolean) {
    full.visible = !half;
    section.visible = half;
  }
  setSection(false);
  return {group, setSection};
}
