import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createStudio } from './finishes';
import { createStacks } from './stacks';
import { createFront } from './front';
import { createCell } from './demos';
import { createAlloyCell, createAlloyStack } from './alloyFin';

export type Mode = 'all'|'cell'|'pair'|'preheat'|'alloy'|'alloy-stack';
export type CoolingMode = 'ground'|'altitude';
export type Pose = 'perspective'|'side'|'end'|'cooler'|'routing';
export type Layers = {nacelle:boolean; compressorCase:boolean; stacks:boolean; hood:boolean; pipes:boolean; firstHood:boolean; cooling:boolean};
type Props = {mode:Mode; pose:Pose; section:boolean; travel:number; layers:Layers; reset:number; fold:number; coolingMode:CoolingMode};
const cameraPresets:Record<Mode,{target:number[];width:number;height:number;angle:number[]}> = {
  all:{target:[1020,0,0],width:2530,height:1250,angle:[-.42,.31,1]},
  preheat:{target:[578,18,0],width:920,height:565,angle:[.55,.78,.86]},
  pair:{target:[954,0,0],width:740,height:560,angle:[.27,.31,1]},
  alloy:{target:[5,12,-5],width:315,height:210,angle:[-.98,.63,.82]},
  'alloy-stack':{target:[0,0,0],width:465,height:430,angle:[-1.3,.43,.80]},
  cell:{target:[0,8,0],width:350,height:245,angle:[.32,.36,1]}
};

const coolerCloseup={target:[345,57,172],width:238,height:186,angle:[.35,.50,1]};
const fuelRoute={target:[785,70,135],width:1190,height:470,angle:[.15,.35,1]};
function cameraFor(p:Props) {
  if (p.mode==='preheat'||p.mode==='all') {
    if (p.pose==='cooler') return coolerCloseup;
    if (p.pose==='routing') return fuelRoute;
  }
  return cameraPresets[p.mode];
}

function disposeTree(root:THREE.Object3D) {
  const geometries=new Set<THREE.BufferGeometry>(), materials=new Set<THREE.Material>();
  root.traverse((o)=>{
    const mesh=o as THREE.Mesh;
    if(mesh.geometry) geometries.add(mesh.geometry);
    if(mesh.material) for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material]) materials.add(m);
    if(mesh instanceof THREE.InstancedMesh) mesh.dispose();
  });
  for(const g of geometries)g.dispose();
  for(const m of materials)m.dispose();
}

export default function Viewer(props:Props) {
  const host=useRef<HTMLDivElement>(null),latest=useRef(props);
  const [status,setStatus]=useState('正在加载前端模型…');
  useEffect(()=>{latest.current=props;},[props]);
  useEffect(()=>{
    const node=host.current;
    if(!node) return;
    const element=node;
    let renderer:THREE.WebGLRenderer;
    try { renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'}); }
    catch { setStatus('三维视图需要 WebGL。请启用浏览器硬件加速后刷新。'); return; }
    const gl=renderer.getContext();
    const info=gl.getExtension('WEBGL_debug_renderer_info');
    const driver=String(gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER));
    const economy=/swiftshader|llvmpipe|lavapipe|softpipe|software rasterizer|software renderer|microsoft basic render|\bwarp\b/i.test(driver);
    const pixelRatio=()=>economy?Math.min(1,680/Math.max(1,element.clientWidth)):Math.min(window.devicePixelRatio||1,2);
    renderer.setPixelRatio(pixelRatio());
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure=.97;
    renderer.localClippingEnabled=true;
    renderer.domElement.setAttribute('aria-label','三维模型，拖动旋转，滚轮缩放');
    element.prepend(renderer.domElement);
    const scene=new THREE.Scene();
    scene.background=new THREE.Color('#eaf0f1');
    const studio=createStudio(renderer,scene,element.clientWidth<700,economy);
    const camera=new THREE.OrthographicCamera(-1,1,1,-1,1,20000);
    const controls=new OrbitControls(camera,renderer.domElement);
    controls.enableDamping=!economy; controls.dampingFactor=.12;controls.minZoom=.33;controls.maxZoom=12;
    controls.zoomToCursor=true;
    const stacks=createStacks(), detail=createCell(), alloy=createAlloyCell();
    let alloyStack:ReturnType<typeof createAlloyStack>|undefined;
    studio.finishGroup(stacks.group);studio.finishGroup(detail.group);studio.finishGroup(alloy.group);
    scene.add(stacks.group,detail.group,alloy.group);
    const grid=new THREE.GridHelper(5000,50,0xa6baba,0xc5d2d2);
    grid.material.transparent=true;grid.material.opacity=.27;grid.material.depthWrite=false;
    scene.add(grid);
    let front:Awaited<ReturnType<typeof createFront>>|undefined, live=true, frame=0, refresh=true;
    controls.addEventListener('change',()=>{refresh=true;});
    let last:Props|undefined;
    createFront().then(f=>{
      if(!live){disposeTree(f.group);return;}
      studio.finishGroup(f.group);front=f;scene.add(f.group);last=undefined;refresh=true;setStatus('');
      element.dataset.front='ready';
    }).catch(()=>{if(live){setStatus('前端资源未能载入，请刷新后重试。');element.dataset.front='error';}});
    let width=0,height=0;
    function resize(){
      width=element.clientWidth;height=element.clientHeight;
      if(width<1||height<1)return;
      renderer.setPixelRatio(pixelRatio());renderer.setSize(width,height,false);
      const p=cameraFor(latest.current),aspect=width/height;
      const span=Math.max(p.height,p.width/aspect);
      camera.left=-span*aspect/2;camera.right=span*aspect/2;camera.top=span/2;camera.bottom=-span/2;
      camera.updateProjectionMatrix();refresh=true;
    }
    function setCamera(p:Props){
      const data=cameraFor(p);
      const dir=new THREE.Vector3().fromArray(p.pose==='side'?[0,0,1]:p.pose==='end'?[-1,0,0]:data.angle);
      controls.reset();
      const target=new THREE.Vector3().fromArray(data.target);
      controls.target.copy(target);
      camera.position.copy(target).addScaledVector(dir.normalize(),data.width*2.3);
      camera.up.set(0,1,0);camera.zoom=1;resize();camera.lookAt(target);controls.update();
    }
    function render() {
      frame=requestAnimationFrame(render);
      if(document.hidden)return;
      const p=latest.current,modeChanged=last?.mode!==p.mode;
      const isAlloyStack=p.mode==='alloy-stack';
      const changed=last!==p;
      if(isAlloyStack&&!alloyStack){
        alloyStack=createAlloyStack();
        studio.finishGroup(alloyStack.group);
        scene.add(alloyStack.group);
      }
      if(modeChanged||last?.pose!==p.pose){
        const preset=cameraFor(p);
        studio.frameLighting(preset.target,preset.width,p.mode==='all');
      }
      if(modeChanged||last?.pose!==p.pose||last?.reset!==p.reset) setCamera(p);
      if(modeChanged||last?.section!==p.section||last?.layers!==p.layers||last?.pose!==p.pose){
        stacks.group.visible=p.mode!=='cell'&&p.mode!=='alloy'&&!isAlloyStack;
        stacks.setFocus(p.pose==='routing'?'supply':p.mode==='pair'?'pair':p.mode==='preheat'?'first':'all');
        stacks.setSection(p.section);
        stacks.setLayers(p.mode==='pair'?{stacks:true,hood:true,pipes:true}:p.layers);
        detail.group.visible=p.mode==='cell';
        alloy.group.visible=p.mode==='alloy';
        if(alloyStack) alloyStack.group.visible=isAlloyStack;
        if(front){front.group.visible=p.mode==='all'||p.mode==='preheat';front.setSection(p.section);front.setLayers(p.layers);}
        grid.visible=p.mode==='all';
        grid.position.set(980,-521,0);
      }
      if(modeChanged||last?.coolingMode!==p.coolingMode) front?.setCoolingMode(p.coolingMode);
      if(p.mode==='alloy' && (modeChanged||last?.fold!==p.fold)) alloy.setFold(p.fold);
      if(isAlloyStack && (modeChanged||last?.fold!==p.fold)) alloyStack?.setFold(p.fold);
      if(modeChanged||last?.travel!==p.travel){
        if(stacks.group.visible) stacks.setTravel(p.travel);
        if(p.mode==='cell') detail.setTravel(p.travel);
      }
      if(modeChanged||last?.section!==p.section||last?.layers!==p.layers||last?.travel!==p.travel||last?.fold!==p.fold||last?.coolingMode!==p.coolingMode) renderer.shadowMap.needsUpdate=true;
      const moved=controls.update();
      if(changed||moved||refresh){
        renderer.render(scene,camera);
        refresh=false;
        element.dataset.fold=String(Math.round(p.fold*100));element.dataset.cooling=p.coolingMode;
        element.dataset.view=p.mode;element.dataset.travel=String(Math.round(p.travel*100));element.dataset.section=String(p.section);
      }
      last=p;
    }
    const observer=new ResizeObserver(resize);observer.observe(element);resize();frame=requestAnimationFrame(render);
    return ()=>{live=false;cancelAnimationFrame(frame);observer.disconnect();controls.dispose();disposeTree(scene);studio.dispose();renderer.dispose();renderer.domElement.remove();};
  },[]);
  return <><div ref={host} className="viewer"/>{status&&(props.mode==='all'||props.mode==='preheat'||status.includes('WebGL'))&&<span role="status" className="viewer-status">{status}</span>}</>;
}
