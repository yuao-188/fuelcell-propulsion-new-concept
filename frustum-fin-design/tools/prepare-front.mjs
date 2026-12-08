import { Document, NodeIO } from '@gltf-transform/core';
import ManifoldModule from 'manifold-3d';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const directory = resolve(import.meta.dirname, '..');
const io = new NodeIO();
const original = await io.read(resolve(directory, '../frustum-design/model.glb'));
const output = new Document();
const scene = output.createScene('进气与共轴压气机');
const binary = output.createBuffer();
const materialCache = new Map();

// Replace the interruption left by the old motor cooling jacket with cast
// longitudinal fins. Unioning the roots with the original body also retains
// the existing through-vents and prevents any duplicate visible surfaces.
async function finnedMotor(primitive) {
  const api = await ManifoldModule();
  api.setup();
  const {Manifold, Mesh} = api;
  const input = new Mesh({
    numProp:3,
    vertProperties:primitive.getAttribute('POSITION').getArray(),
    triVerts:new Uint32Array(primitive.getIndices().getArray()),
  });
  input.merge();
  const body = new Manifold(input);
  const root = 143;
  const points = [];
  // x, height above root: leave an exposed land ahead of each silver cap.
  for (const [x,h] of [[270.5, 4.5], [277, 15], [283, 21], [286, 22],
    [397, 22], [400, 21], [406, 15], [412.5, 4.5]]) {
    for (const sign of [-1, 1]) {
      for (const [rise,width] of [[0,4.6], [h*.27,3.5], [h-1.3,1.85], [h,1.0]]) {
        points.push([x, root + rise, sign * width]);
      }
    }
  }
  const blade = Manifold.hull(points);
  const fins = Array.from({length:28}, (_, i) => blade.rotate([i * 360 / 28, 0, 0]));
  const result = Manifold.union([body, ...fins]);
  if (result.status() !== 'NoError') throw new Error('Invalid finned motor housing');
  const withNormals = result.calculateNormals(0, 35);
  const data = withNormals.getMesh();
  const positions = new Float32Array(data.numVert * 3);
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < data.numVert; i++) {
    const offset = i * data.numProp;
    positions.set(data.vertProperties.subarray(offset, offset + 3), i * 3);
    normals.set(data.vertProperties.subarray(offset + 3, offset + 6), i * 3);
  }
  const indices = new Uint32Array(data.triVerts);
  for (const part of [withNormals, result, ...fins, blade, body]) part.delete();
  return {positions, normals, indices};
}

// Both shells run to the original 14 mm lumen at x740. The replacement
// contraction starts at the rear of the main motor, forty-two mm earlier.
function lumen(x, start, initialRadius) {
  const t = Math.max(0, Math.min(1, (x - start) / (740 - start)));
  return initialRadius + (14 - initialRadius) * t * t * (3 - 2 * t);
}
const radialScale = x => lumen(x, 438, 153) / lumen(x, 480, 165);

function makeMaterial(source) {
  if (!materialCache.has(source)) {
    const material = output.createMaterial(source.getName())
      .setBaseColorFactor(source.getBaseColorFactor())
      .setMetallicFactor(source.getMetallicFactor())
      .setRoughnessFactor(source.getRoughnessFactor())
      .setDoubleSided(true);
    materialCache.set(source, material);
  }
  return materialCache.get(source);
}

for (const node of original.getRoot().listNodes()) {
  const {group, id} = node.getExtras();
  if (!['front', 'outerShell', 'statorSupport'].includes(group)) continue;
  if (id === 'outer-shell-mounting-ears') continue;
  const mesh = output.createMesh(id);
  for (const source of node.getMesh().listPrimitives()) {
    const {positions, normals, indices:indexSource} = id === 'main-motor'
      ? await finnedMotor(source)
      : {
        positions:new Float32Array(source.getAttribute('POSITION').getArray()),
        normals:new Float32Array(source.getAttribute('NORMAL').getArray()),
        indices:source.getIndices().getArray(),
      };
    if (id.startsWith('compressor-')) {
      for (let i = 0; i < positions.length; i += 3) {
        const [x, y, z] = positions.subarray(i, i + 3);
        const k = radialScale(x);
        const dk = (radialScale(x + .005) - radialScale(x - .005)) / .01;
        const ny = normals[i + 1] / k;
        const nz = normals[i + 2] / k;
        const nx = normals[i] - dk * (y * ny + z * nz);
        const length = Math.hypot(nx, ny, nz) || 1;
        normals.set([nx / length, ny / length, nz / length], i);
        positions[i + 1] = y * k;
        positions[i + 2] = z * k;
      }
    }
    const primitive = output.createPrimitive().setMaterial(makeMaterial(source.getMaterial()));
    for (const [name, values] of [['POSITION', positions], ['NORMAL', normals]]) {
      primitive.setAttribute(name, output.createAccessor().setType('VEC3').setArray(values).setBuffer(binary));
    }
    const indices = positions.length / 3 < 65536 ? new Uint16Array(indexSource) : new Uint32Array(indexSource);
    primitive.setIndices(output.createAccessor().setType('SCALAR').setArray(indices).setBuffer(binary));
    mesh.addPrimitive(primitive);
  }
  scene.addChild(output.createNode(id).setMesh(mesh).setExtras({id, group, label:node.getName()}));
}

await mkdir(resolve(directory, 'assets'), {recursive:true});
await io.write(resolve(directory, 'assets/front.glb'), output);
console.log('Retained front components:', output.getRoot().listNodes().length);
