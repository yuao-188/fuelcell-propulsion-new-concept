import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { STAGES } from './stacks';

// Axial stations of the annular wall in model coordinates.
type Station = [x: number, inner: number, outer: number];

export const firstInletGlandWall = {inner:232, outer:234.2} as const;
const {inner:barrelInner, outer:barrelOuter} = firstInletGlandWall;
const barrelStart = 301, barrelEnd = 400;
export const firstInletPorts = { inlet:{x:308, angle:1}, outlet:{x:389, angle:1.15} } as const;
const feedthroughs = [firstInletPorts.inlet, firstInletPorts.outlet];
const portRadius = 5.7;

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

// Slice the cylinder at successive chords of each circular, radially drilled
// port. Both shell faces have the same hole when projected onto its tangent plane.
function drilledBarrel() {
  const sides = 144, boreSteps = 32, tau = Math.PI * 2;
  const rows = [{x:barrelStart, angle:Math.round(feedthroughs[0].angle*sides/tau)*tau/sides, chord:0}];
  for (const port of feedthroughs) {
    for (let i=0; i<=boreSteps; i++) {
      const t = Math.PI*i/boreSteps;
      rows.push({x:port.x-portRadius*Math.cos(t), angle:port.angle, chord:portRadius*Math.sin(t)});
    }
  }
  const lastAngle = feedthroughs[feedthroughs.length - 1].angle;
  rows.push({x:barrelEnd, angle:Math.round(lastAngle*sides/tau)*tau/sides, chord:0});

  const positions:number[] = [], normals:number[] = [], indices:number[] = [];
  function vertex(x:number, r:number, a:number, nx:number, ny:number, nz:number) {
    positions.push(x,r*Math.cos(a),r*Math.sin(a));
    normals.push(nx,ny,nz);
    return positions.length/3 - 1;
  }
  function quad(a:number,b:number,c:number,d:number) {
    indices.push(a,b,c, a,c,d);
  }
  for (const [r, sign] of [[barrelInner,-1],[barrelOuter,1]] as const) {
    for (const [rowIndex,row] of rows.entries()) {
      const gap = Math.asin(row.chord/r);
      for (let i=0; i<=sides; i++) {
        const a = row.angle+gap+(tau-2*gap)*i/sides;
        const k = vertex(row.x,r,a,0,sign*Math.cos(a),sign*Math.sin(a));
        if (!i || !rowIndex) continue;
        const prev=k-sides-1;
        if (sign>0) quad(prev-1,prev,k,k-1);
        else quad(prev-1,k-1,k,prev);
      }
    }
  }
  for (const port of feedthroughs) {
    const first=positions.length/3;
    for (let i=0; i<=2*boreSteps; i++) {
      const t = Math.PI*i/boreSteps;
      const chord=portRadius*Math.sin(t);
      for (const r of [barrelInner,barrelOuter]) {
        vertex(port.x-portRadius*Math.cos(t), r, port.angle+Math.asin(chord/r),
          Math.cos(t), Math.sin(t)*Math.sin(port.angle), -Math.sin(t)*Math.cos(port.angle));
      }
      if (i) {
        const k=first+2*i;
        quad(k-2,k-1,k+1,k);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  geometry.setIndex(indices);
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
    [293,233.65,234.05], [293.3,232.65,235.05], [294.2,232,235.7],
    [295.6,231.83,235.87], [297.4,231.87,235.38], [299.1,231.98,234.39],
    [barrelStart,barrelInner,barrelOuter],
  ];
  const barrel: Station[] = [lip[lip.length-1], [barrelEnd,barrelInner,barrelOuter]];
  const main: Station[] = [];
  const endRadius = stage.outerFront + .9;
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const x = THREE.MathUtils.lerp(barrelEnd, stage.front - 7, t);
    const inside = THREE.MathUtils.lerp(barrelInner, endRadius, t*t*(3 - 2*t));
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
      ['一级导流罩换热器段',barrel,skin],
      ['一级导流罩罩身',main,skin],
      ['一级导流罩出口包边',aft,trim]
    ] as const) {
      const geometry = profile===barrel && !half
        ? drilledBarrel() : revolvedWall(profile,half,profile===lip,profile===aft);
      const mesh = new THREE.Mesh(geometry,material);
      mesh.name = name;
      parent.add(mesh);
    }
  }
  const cuts = new THREE.Mesh(cutEdges([...lip, ...barrel.slice(1), ...main.slice(1), ...aft.slice(1)]), edge);
  cuts.name = '一级导流罩剖切边';
  section.add(cuts);
  function setSection(half: boolean) {
    full.visible = !half;
    section.visible = half;
  }
  setSection(false);
  return {group, setSection};
}
