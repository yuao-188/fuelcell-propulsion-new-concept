import * as THREE from 'three';

type SurfaceData = { id?: string; group?: string; finish?: string };
type Finish = {
  color: THREE.ColorRepresentation; metalness: number; roughness: number;
  grain: 'brushed' | 'blasted'; scale: number; variation: number; relief: number; reflection: number;
};

// Both maps are generated locally, with fixed seeds and periodic interpolation.
// R stores only fine micro-height; G stores uniform fine roughness. There is no
// low-frequency cloud, tint noise or embossed large-scale surface deformation.
function grainTexture(kind: Finish['grain'], renderer: THREE.WebGLRenderer) {
  const size = 512, canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d')!;
  const image = context.createImageData(size, size);
  let seed = kind === 'brushed' ? 0x74ac51 : 0x63bd29;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const rows = Float32Array.from({ length: size }, random);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const index = (y * size + x) * 4, fine = random();
    const streak = (rows[y] * 2 + rows[(y + 1) % size] + rows[(y + size - 1) % size]) / 4;
    const height = kind === 'brushed' ? .72 * streak + .28 * fine : fine;
    const roughness = .5 + (height - .5) * .38;
    image.data[index] = Math.round(height * 255);
    image.data[index + 1] = Math.round(roughness * 255);
    image.data[index + 2] = 128;
    image.data[index + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.name = `procedural-${kind}-metal`;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.NoColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return texture;
}

const isGraphitePlate = (data: SurfaceData) => ['graphite-plates', 'radial-cell-plate'].includes(data.finish ?? '')
  || /^stack-\d+-\d+$/.test(data.id ?? '');

function surfaceFinish(source: THREE.MeshStandardMaterial, data: SurfaceData): Finish {
  const id = data.id ?? '', group = data.group ?? '';
  const base: Finish = { color: source.color.clone(), metalness: .78, roughness: .34,
    grain: 'brushed', scale: 180, variation: .17, relief: .035, reflection: 1.05 };
  // Explicit assembly finishes take precedence over broad legacy ID rules.
  // Keep each exported part's colour, including the copper winding section.
  const assemblyFinishes:Record<string,Partial<Finish>>={
    'motor-stator-housing': {metalness:.68,roughness:.41,grain:'blasted',scale:100,variation:.07,relief:.01,reflection:1.0},
    'motor-machined-endcaps': {metalness:.92,roughness:.25,scale:90,variation:.06,relief:.008,reflection:1.15},
    'motor-laminated-steel': {metalness:.65,roughness:.51,grain:'blasted',scale:60,variation:.06,relief:.008,reflection:.85},
    'motor-copper-windings': {metalness:.92,roughness:.29,scale:45,variation:.06,relief:.006,reflection:1.12},
    'motor-rotor-steel': {metalness:.90,roughness:.28,scale:70,variation:.06,relief:.008,reflection:1.12},
    'motor-insulated-terminals': {metalness:.02,roughness:.68,grain:'blasted',scale:60,variation:.04,relief:.004,reflection:.55},
    'casing-satin': {metalness:.78,roughness:.43,scale:240,variation:.045,relief:.006,reflection:.95},
    'machined-aluminium': {metalness:.94,roughness:.24,scale:90,variation:.06,relief:.007,reflection:1.18},
    'access-panel': {metalness:.80,roughness:.40,scale:190,variation:.05,relief:.007,reflection:.98},
    'dark-gasket': {metalness:.01,roughness:.75,grain:'blasted',scale:70,variation:.035,relief:.004,reflection:.45},
    'service-conduit': {metalness:.82,roughness:.38,scale:75,variation:.07,relief:.009,reflection:1.0},
    'electrical-housing': {metalness:.75,roughness:.37,grain:'blasted',scale:110,variation:.08,relief:.01,reflection:1.0},
    'connector-polymer': {metalness:.02,roughness:.63,grain:'blasted',scale:75,variation:.04,relief:.004,reflection:.55},
    'machined-fastener': {metalness:.94,roughness:.26,scale:65,variation:.045,relief:.006,reflection:1.12},
  };
  if(data.finish&&assemblyFinishes[data.finish])return {...base,...assemblyFinishes[data.finish]};
  // Plate spacing comes entirely from the radial solids and open axial slots.
  if (isGraphitePlate(data)) return { ...base, color: '#414b50', metalness: .16, roughness: .56,
    grain: 'blasted', scale: 95, variation: .08, relief: .012, reflection: .7 };
  if (data.finish === 'insulating-seal' || id.startsWith('stack-seals-')) return { ...base,
    color: '#253138', metalness: .03, roughness: .76, grain: 'blasted', variation: .05, relief: .006, reflection: .5 };
  if (id.includes('fastener') || id.includes('washer')) return { ...base, color: '#77858e',
    metalness: .94, roughness: .27, scale: 100, variation: .1, relief: .012 };
  if (id.startsWith('compressor-diffuser-') || id === 'compressor-return-channel') return { ...base,
    color: '#526b7c', metalness: .86, roughness: .34, variation: .12, relief: .018, reflection: 1.05 };
  if (id.startsWith('compressor-rotor-')) return { ...base,
    color: '#d6e1e8', metalness: .94, roughness: .24, variation: .1, relief: .012, reflection: 1.2 };
  if (id.includes('flange') || id.includes('cap') || id.startsWith('stack-frames-') || id.startsWith('compressor-shroud-') || id === 'compressor-return-diaphragm') {
    return { ...base, color: '#a9b5bd', metalness: .93, roughness: .28, variation: .14, relief: .024, reflection: 1.15 };
  }
  if (id === 'fan' || id === 'fan-spinner' || id === 'fan-stators' || id.startsWith('compressor-rotor-')) return { ...base,
    color: '#aebbc5', metalness: .96, roughness: .235, variation: .12, relief: .014, reflection: 1.2 };
  if (id === 'main-motor') return { ...base, color: '#ad8a46', metalness: .84, roughness: .33,
    grain: 'blasted', scale: 145, variation: .15, relief: .025, reflection: 1.05 };
  if (id.startsWith('compressor-motor-')) return { ...base, color: '#b29350', metalness: .78, roughness: .32,
    grain: 'blasted', scale: 100, variation: .12, relief: .015 };
  if (group === 'compressorCase') return { ...base, color: '#b49a62', metalness: .82, roughness: .31,
    grain: 'blasted', scale: 145, variation: .16, relief: .025, reflection: 1.1 };
  if (group === 'outerShell') return { ...base, color: source.color.clone(),
    metalness: .91, roughness: id.includes('seam') ? .26 : .37, scale: 240, variation: .2, relief: .038, reflection: 1.12 };
  if (group === 'innerShell') return { ...base, color: '#82939f', metalness: .85, roughness: .43,
    grain: 'blasted', scale: 175, variation: .19, relief: .03, reflection: 1.0 };
  if (group === 'variableIntake') {
    if (/seal|overlap/.test(id)) return { ...base, color: '#768c99', metalness: .86, roughness: .34,
      scale: 95, variation: .1, relief: .014 };
    if (/rod|actuator|link|hinge|pin/.test(id)) return { ...base, color: '#b3c1c9', metalness: .96,
      roughness: .23, scale: 80, variation: .08, relief: .01, reflection: 1.2 };
    return { ...base, color: '#aebec8', metalness: .91, roughness: .30,
      scale: 150, variation: .13, relief: .018, reflection: 1.15 };
  }
  if (group === 'interstageGuide') return { ...base, color: '#788e9c', metalness: .86, roughness: .38,
    scale: 160, variation: .12, relief: .02 };
  if (group === 'intakeOuter') return { ...base, color: '#46738d', metalness: .75, roughness: .34,
    scale: 145, variation: .15, relief: .024, reflection: 1.1 };
  if (group === 'intakeInner') return { ...base, color: '#35596d', metalness: .7, roughness: .42,
    grain: 'blasted', scale: 130, variation: .14, relief: .02 };
  if (['air', 'hydrogen', 'return'].includes(group)) return { ...base, metalness: .43, roughness: .35,
    grain: 'blasted', scale: 90, variation: .075, relief: .009, reflection: .85 };
  if (group === 'anodeInternal') return { ...base, color: '#657780', metalness: .72, roughness: .4,
    scale: 90, variation: .11, relief: .018 };
  if (['cathodeExhaust', 'cathodeDrain', 'anodeDrain'].includes(group)) return { ...base,
    metalness: .55, roughness: .33, grain: 'blasted', scale: 90, variation: .08, relief: .009 };
  if (['cathodeSeparator', 'anodeSeparator'].includes(group)) return { ...base,
    metalness: .8, roughness: .3, scale: 100, variation: .12, relief: .018 };
  if (group === 'stage0Recuperator') {
    if (id.includes('coils') || id.includes('manifolds')) return { ...base, color: source.color.clone(), metalness: .91, roughness: .25, scale: 55, variation: .08, relief: .012, reflection: 1.16 };
    return { ...base, color: '#8ea3af', metalness: .88, roughness: .29, scale: 120, variation: .1, relief: .015, reflection: 1.12 };
  }
  if (group === 'reactionRecuperator') {
    if (id.includes('coil')) return { ...base, color: '#d27d46', metalness: .92, roughness: .24, scale: 45, variation: .07, relief: .01, reflection: 1.18 };
    return { ...base, color: '#6f8b99', metalness: .85, roughness: .31, scale: 95, variation: .09, relief: .014 };
  }
  if (group === 'recuperationPiping') return { ...base, color: '#d97236', metalness: .54, roughness: .33, grain: 'blasted', scale: 85, variation: .08, relief: .01, reflection: .95 };
  if (group === 'recuperationValves') return { ...base, color: source.color.clone(), metalness: .91, roughness: .25, scale: 80, variation: .08, relief: .012, reflection: 1.15 };
  if (group === 'interstageMixer') return { ...base, color: '#8ca4b1', metalness: .89, roughness: .28, scale: 95, variation: .1, relief: .014, reflection: 1.12 };
  if (group === 'tailNozzle') return { ...base, color: '#90a3ae', metalness: .90, roughness: .28, scale: 140, variation: .11, relief: .016, reflection: 1.14 };
  if (group === 'wiring') return { ...base, metalness: .06, roughness: .61,
    grain: 'blasted', scale: 80, variation: .04, relief: .004, reflection: .65 };
  return base;
}

export function createEngineeringMaterials(renderer: THREE.WebGLRenderer) {
  const textures = { brushed: grainTexture('brushed', renderer), blasted: grainTexture('blasted', renderer) };

  function applyFinish(material: THREE.MeshPhysicalMaterial, finish: Finish, section = false) {
    material.dithering = true;
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, {
        finishGrain: { value: textures[finish.grain] }, finishScale: { value: finish.scale },
        finishVariation: { value: finish.variation }, finishRelief: { value: section ? 0 : finish.relief * .3 },
      });
      shader.vertexShader = `varying vec3 vFinishPosition;
varying vec3 vFinishNormal;
${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
  vFinishPosition=(modelMatrix*vec4(position,1.0)).xyz;
  vFinishNormal=normalize(mat3(modelMatrix)*normal);`);
      shader.fragmentShader = `varying vec3 vFinishPosition;
varying vec3 vFinishNormal;
uniform sampler2D finishGrain;
uniform float finishScale,finishVariation,finishRelief;
${shader.fragmentShader}`;
      // World-space triplanar projection needs no UVs and does not change the
      // imported geometry. Automatic mip filtering keeps fine grain stable.
      shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  vec3 grainWeights=pow(abs(normalize(vFinishNormal)),vec3(4.0));
  grainWeights/=max(dot(grainWeights,vec3(1.0)),0.0001);
  vec3 grainPoint=vFinishPosition/finishScale;
  vec3 grainSample=texture2D(finishGrain,grainPoint.yz).rgb*grainWeights.x
    +texture2D(finishGrain,grainPoint.xz).rgb*grainWeights.y
    +texture2D(finishGrain,grainPoint.xy).rgb*grainWeights.z;
  roughnessFactor=clamp(roughnessFactor+(grainSample.g-0.5)*2.0*finishVariation,0.16,0.88);
  float finishHeight=(grainSample.r-0.5)*finishRelief;`);
      // Surface-gradient bump perturbation: physically small relief in the
      // millimetre model coordinates, without screen-space outlines or passes.
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  vec3 grainDx=dFdx(-vViewPosition),grainDy=dFdy(-vViewPosition);
  vec3 grainR1=cross(grainDy,normal),grainR2=cross(normal,grainDx);
  float grainDet=dot(grainDx,grainR1)*faceDirection;
  if(abs(grainDet)>0.00000001) {
    vec3 grainGradient=sign(grainDet)*(dFdx(finishHeight)*grainR1+dFdy(finishHeight)*grainR2);
    vec3 grainNormal=normalize(abs(grainDet)*normal-grainGradient);
    normal=normalize(normal+clamp(grainNormal-normal,vec3(-0.018),vec3(0.018)));
  }`);
    };
    material.customProgramCacheKey = () => 'engineering-metal-v4-physical-plates';
  }

  const create = (source: THREE.MeshStandardMaterial, data: SurfaceData) => {
    const finish = surfaceFinish(source, data);
    const material = new THREE.MeshPhysicalMaterial({ color: finish.color, metalness: finish.metalness,
      roughness: finish.roughness, envMapIntensity: finish.reflection, side: THREE.DoubleSide,
      clearcoat: 0, clearcoatRoughness: .5 });
    material.clipShadows = true;
    applyFinish(material, finish);
    return material;
  };
  const section = (source: THREE.MeshStandardMaterial, data: SurfaceData) => {
    const finish = surfaceFinish(source, data);
    const graphite=isGraphitePlate(data),insulated=finish.metalness<.1;
    const material = new THREE.MeshPhysicalMaterial({
      color: finish.color, metalness: graphite ? .1 : Math.min(finish.metalness, .72),
      roughness: graphite ? .64 : insulated ? finish.roughness : Math.max(.3,Math.min(.62,finish.roughness+.06)),
      envMapIntensity: insulated ? .55 : .9, side: THREE.DoubleSide,
      stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc,
      stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp,
    });
    applyFinish(material, { ...finish, variation: finish.variation * .55 }, true);
    return material;
  };
  return { create, section, dispose: () => Object.values(textures).forEach(texture => texture.dispose()) };
}
