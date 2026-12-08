import * as THREE from 'three';
import { STAGES } from './stacks';
import { createPlateMaterials, finSlideSlope, makePlateParts } from './plate';

const clamp01 = (v: number) => THREE.MathUtils.clamp(v, 0, 1);

export function createCell() {
  const stage = STAGES[0];
  const materials = createPlateMaterials();
  const group = new THREE.Group();
  const slider = new THREE.Group();
  group.name = '一级单电池局部剖面';
  slider.name = '径向滑动部件';
  group.add(slider);
  for (const part of makePlateParts(stage, 'cut')) {
    const mesh = new THREE.Mesh(part.geometry, materials[part.material]);
    mesh.name = part.label;
    (part.moving ? slider : group).add(mesh);
  }

  function setTravel(t: number) {
    const stroke = stage.finTravel * clamp01(t);
    slider.position.set(0, stroke, stroke * finSlideSlope(stage));
  }
  return { group, setTravel };
}
