import { NodeIO } from '@gltf-transform/core';
import ManifoldModule from 'manifold-3d';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const io = new NodeIO();
const doc = await io.read(resolve(root, '../frustum-fin-design/assets/front.glb'));
const motor = doc.getRoot().listNodes().find(node => node.getExtras().id === 'main-motor');
const part = motor.getMesh().listPrimitives()[0];
const api = await ManifoldModule();
api.setup();
const { Mesh, Manifold, CrossSection } = api;

const input = new Mesh({
  numProp: 3,
  vertProperties: part.getAttribute('POSITION').getArray(),
  triVerts: new Uint32Array(part.getIndices().getArray()),
});
input.merge();
const housing = new Manifold(input);

// Follow the two circumferential pipes through the existing fins. The
// inside edge of either bore is radially above the unbroken motor barrel.
const bore = CrossSection.circle(4.2, 28);
const profile = bore.translate([152, 0]);
const torus = profile.revolve(224);
const aroundMotor = torus.rotate([0, 90, 0]);
const cuts = [330, 367].map(x => aroundMotor.translate([x, 0, 0]));
const drilled = Manifold.difference([housing, ...cuts]);
if (drilled.status() !== 'NoError' || drilled.genus() !== housing.genus() + 2 * 28) {
  throw new Error('Expected two continuous openings through each of the 28 motor fins');
}

const shaded = drilled.calculateNormals(0, 35);
const data = shaded.getMesh();
const positions = new Float32Array(3 * data.numVert);
const normals = new Float32Array(positions.length);
for (let i = 0; i < data.numVert; i++) {
  const offset = i * data.numProp;
  positions.set(data.vertProperties.subarray(offset, offset + 3), i * 3);
  normals.set(data.vertProperties.subarray(offset + 3, offset + 6), i * 3);
}
part.getAttribute('POSITION').setArray(positions);
part.getAttribute('NORMAL').setArray(normals);
const Indices = data.numVert < 65536 ? Uint16Array : Uint32Array;
part.getIndices().setArray(new Indices(data.triVerts));
await io.write(resolve(root, 'assets/front.glb'), doc);
for (const solid of [shaded, drilled, ...cuts, aroundMotor, torus, profile, bore, housing]) {
  solid.delete();
}
