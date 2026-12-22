import * as THREE from 'three';
import { createEngineeringMaterials } from './materials';

function surface(mesh:THREE.Mesh, material:THREE.MeshStandardMaterial) {
  const tag = material.userData.finish as string | undefined;
  const name = mesh.name;
  if (tag === 'membrane' || /膜电极/.test(name)) return null;
  if (tag === 'gasket' || /密封/.test(name)) return {finish:'dark-gasket'};
  if (tag === 'graphite' || /石墨/.test(name)) return {finish:'graphite-plates'};
  if (tag === 'brushed-metal') return {finish:'casing-satin'};
  if (/压气机收缩锥壳/.test(name)) return {group:'compressorCase'};
  if (/接合面|接缝/.test(name)) return {finish:'motor-copper-windings'};
  if (/贴身进气内壁/.test(name)) return {group:'intakeInner'};
  if (/导流罩|尾罩/.test(name)) return {group:'interstageGuide'};
  if (/管|供氢|湿尾气|回氢|进气口|排气口/.test(name)) return {group:'air'};
  if (/compressor-drive.*windings/.test(name)) return {finish:'motor-copper-windings'};
  if (/compressor-drive.*terminals/.test(name)) return {finish:'motor-insulated-terminals'};
  return mesh.userData.id ? mesh.userData : {finish:'casing-satin'};
}

function reflectedStudio(renderer:THREE.WebGLRenderer, economy:boolean) {
  // These bright strips and dark flags reproduce the earlier exhibit lighting.
  const studio = new THREE.Scene();
  studio.background = new THREE.Color('#56616a');
  const box = new THREE.BoxGeometry(1,1,1);
  const materials:THREE.MeshBasicMaterial[] = [];
  function card(position:number[], size:number[], luminance:number) {
    const material = new THREE.MeshBasicMaterial({color:new THREE.Color().setScalar(luminance)});
    materials.push(material);
    const mesh = new THREE.Mesh(box,material);
    mesh.position.fromArray(position);
    mesh.scale.fromArray(size);
    studio.add(mesh);
  }
  card([0,6,1],[16,.1,4],3.8);
  card([-6,2,3],[.1,6,11],2.6);
  card([2,1.4,7],[13,1.2,.1],3);
  card([0,-1.6,6],[16,2.5,.1],.14);
  card([5,3,-6],[7,4,.1],1.7);
  card([0,-6,0],[16,.1,12],.16);
  const generator = new THREE.PMREMGenerator(renderer);
  const target = generator.fromScene(studio,.04,.1,100,{size:economy?64:256});
  box.dispose();
  materials.forEach(m=>m.dispose());
  generator.dispose();
  return target;
}

export function createStudio(renderer:THREE.WebGLRenderer, scene:THREE.Scene, compact:boolean, economy:boolean) {
  const finishes = createEngineeringMaterials(renderer);
  const environment = reflectedStudio(renderer,economy);
  scene.background = new THREE.Color(0xffffff);
  scene.environment = environment.texture;
  scene.environmentIntensity = .95;
  scene.add(new THREE.HemisphereLight('#edf5ff','#57636e',.38));
  const key = new THREE.DirectionalLight('#fff5e6',2.15);
  const fill = new THREE.DirectionalLight('#cbdfea',.58);
  const rim = new THREE.DirectionalLight('#f0f6ff',1.05);
  scene.add(key,key.target,fill,fill.target,rim,rim.target);
  renderer.shadowMap.enabled = !economy;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  key.castShadow = true;
  const size = Math.min(renderer.capabilities.maxTextureSize, compact?1024:2048);
  key.shadow.mapSize.set(size,size);
  key.shadow.bias = -.00014;
  const applied = new Set<THREE.Material>();
  function useEconomy() {
    if(economy)return;
    economy=true;
    renderer.shadowMap.enabled=false;
    for(const material of applied) {
      material.onBeforeCompile=THREE.Material.prototype.onBeforeCompile;
      material.customProgramCacheKey=THREE.Material.prototype.customProgramCacheKey;
      material.dithering=false;material.needsUpdate=true;
    }
  }
  function finishGroup(root:THREE.Object3D) {
    root.traverse(node=>{
      if (!(node instanceof THREE.Mesh)) return;
      const materials = Array.isArray(node.material)?node.material:[node.material];
      const solid = materials.every(m=>m instanceof THREE.MeshStandardMaterial && !m.transparent);
      node.castShadow = solid;
      node.receiveShadow = solid;
      for (const material of materials) {
        if (!(material instanceof THREE.MeshStandardMaterial) || applied.has(material)) continue;
        applied.add(material);
        if (material.transparent || material.userData.keepColor) continue;
        const data = surface(node, material);
        if (!data) {
          material.metalness = .06;
          material.roughness = .67;
          continue;
        }
        // Keep the original material reference; the cutaway controls update its clipping planes.
        const finish = finishes.create(material,data);
        material.color.copy(finish.color);
        material.roughness = finish.roughness;
        material.metalness = finish.metalness;
        material.envMapIntensity = finish.envMapIntensity;
        material.clipShadows = true;
        if(economy){finish.dispose();continue;}
        material.dithering = true;
        material.onBeforeCompile = (shader,gl)=>{
          finish.onBeforeCompile(shader,gl);
          shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>',
            '#include <project_vertex>\n vFinishPosition=position; vFinishNormal=normal;');
        };
        material.customProgramCacheKey = ()=>'4b-brushed';
        material.needsUpdate = true;
        finish.dispose();
      }
    });
  }

  function frameLighting(target:number[], span:number) {
    const centre = new THREE.Vector3().fromArray(target);
    const lightPositions = [
      [key,-.50,1,.80], [fill,.70,.42,-.90], [rim,.68,1,-.84],
    ] as const;
    for(const [light,x,y,z] of lightPositions) {
      light.position.set(x,y,z).multiplyScalar(span*1.5).add(centre);
      light.target.position.copy(centre);
    }
    const radius = span*.66;
    const camera = key.shadow.camera;
    camera.left = camera.bottom = -radius;
    camera.right = camera.top = radius;
    camera.near = span*.46;
    camera.far = span*4.5;
    camera.updateProjectionMatrix();
    key.shadow.normalBias = span*.00025;
  }
  return { finishGroup, frameLighting, useEconomy, dispose() {
    key.shadow.dispose();
    environment.dispose();
    finishes.dispose();
  } };
}
