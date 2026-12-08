import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createStudio } from './finishes';
import { createStacks } from './stacks';
import { createFront } from './front';
import { createCell, createFlow, createPreheatFlow } from './demos';

export type Mode = 'all'|'cell'|'pair'|'preheat';
export type Pose = 'perspective'|'side'|'end'|'mechanism';
export type Layers = {nacelle:boolean; compressorCase:boolean; stacks:boolean; hood:boolean; pipes:boolean};
type Props = {mode:Mode; pose:Pose; section:boolean; travel:number; layers:Layers; reset:number; playing:boolean};
const cameraPresets:Record<Mode,{target:number[];width:number;height:number;angle:number[]}> = {
  all:{target:[1020,0,0],width:2530,height:1250,angle:[-.42,.31,1]},
  preheat:{target:[578,18,0],width:920,height:565,angle:[.55,.78,.86]},
  pair:{target:[954,0,0],width:740,height:560,angle:[.27,.31,1]},
  cell:{target:[0,8,0],width:350,height:245,angle:[.32,.36,1]}
};

const mechanismView = {target:[5,3,3],width:158,height:138,angle:[.17,.15,1]};
function presetFor(p: Props) {
  return p.mode==='cell' && p.pose==='mechanism' ? mechanismView : cameraPresets[p.mode];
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
    let economy=/swiftshader|llvmpipe|lavapipe|softpipe|software rasterizer|software renderer|microsoft basic render|\bwarp\b/i.test(driver);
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
    const stacks=createStacks(), detail=createCell(), pairFlow=createFlow(), preheatFlow=createPreheatFlow();
    studio.finishGroup(stacks.group);studio.finishGroup(detail.group);
    scene.add(stacks.group,detail.group,pairFlow.group,preheatFlow.group);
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
      const p=presetFor(latest.current),aspect=width/height;
      const span=Math.max(p.height,p.width/aspect);
      camera.left=-span*aspect/2;camera.right=span*aspect/2;camera.top=span/2;camera.bottom=-span/2;
      camera.updateProjectionMatrix();refresh=true;
    }
    function setCamera(p:Props){
      const data=presetFor(p);
      const dir=new THREE.Vector3().fromArray(p.pose==='perspective'||p.pose==='mechanism'?data.angle:p.pose==='side'?[0,0,1]:[-1,0,0]);
      controls.reset();
      const target=new THREE.Vector3().fromArray(data.target);
      controls.target.copy(target);
      camera.position.copy(target).addScaledVector(dir.normalize(),data.width*2.3);
      camera.up.set(0,1,0);camera.zoom=1;resize();camera.lookAt(target);controls.update();
    }
    let elapsed=0,prev=performance.now(),lastAnimated=0,slowFrames=0;
    function reduceRenderCost(p:Props){
      economy=true;
      studio.useEconomy();
      const preset=presetFor(p);
      studio.frameLighting(preset.target,preset.width,p.mode==='all');
      controls.enableDamping=false;
      resize();refresh=true;
    }
    function render(now:number) {
      frame=requestAnimationFrame(render);
      const frameTime=now-prev;prev=now;
      if(document.hidden)return;
      const p=latest.current,modeChanged=last?.mode!==p.mode;
      const changed=last!==p;
      if(modeChanged||last?.pose!==p.pose){
        const preset=presetFor(p);
        studio.frameLighting(preset.target,preset.width,p.mode==='all');
      }
      if(modeChanged||last?.pose!==p.pose||last?.reset!==p.reset) setCamera(p);
      if(modeChanged||last?.section!==p.section||last?.layers!==p.layers){
        stacks.group.visible=p.mode!=='cell';
        stacks.setFocus(p.mode==='pair'?'pair':p.mode==='preheat'?'first':'all');
        stacks.setSection(p.section);
        stacks.setLayers(p.mode==='pair'?{stacks:true,hood:true,pipes:true}:p.layers);
        detail.group.visible=p.mode==='cell';
        pairFlow.group.visible=p.mode==='pair';preheatFlow.group.visible=p.mode==='preheat';
        if(front){front.group.visible=p.mode==='all'||p.mode==='preheat';front.setSection(p.section);front.setLayers(p.layers);}
        grid.visible=p.mode==='all';
        grid.position.set(980,-521,0);
      }
      if(modeChanged||last?.travel!==p.travel){
        if(p.mode!=='cell') stacks.setTravel(p.travel);
        if(p.mode==='cell') detail.setTravel(p.travel);
      }
      if(modeChanged||last?.section!==p.section||last?.layers!==p.layers||last?.travel!==p.travel) renderer.shadowMap.needsUpdate=true;
      const animated=(p.mode==='pair'||p.mode==='preheat')&&p.playing;
      const animFrame=animated&&(!economy||now-lastAnimated>=180);
      if(animated&&!changed)elapsed+=Math.min(frameTime,450)/1000;
      if(animFrame)lastAnimated=now;
      if(changed||animFrame){if(p.mode==='pair')pairFlow.update(elapsed,p.travel);else if(p.mode==='preheat')preheatFlow.update(elapsed,p.travel);}
      const moved=controls.update();
      if(changed||animFrame||moved||refresh){
        const start=performance.now();
        renderer.render(scene,camera);
        refresh=false;
        if(!economy&&animated&&!changed){
          const tooSlow=performance.now()-start>75 || frameTime>100;
          slowFrames=tooSlow?slowFrames+1:Math.max(0,slowFrames-1);
          if(slowFrames>=5)reduceRenderCost(p);
        }
        element.dataset.view=p.mode;element.dataset.travel=String(Math.round(p.travel*100));element.dataset.section=String(p.section);
      }
      last=p;
    }
    const observer=new ResizeObserver(resize);observer.observe(element);resize();frame=requestAnimationFrame(render);
    return ()=>{live=false;cancelAnimationFrame(frame);observer.disconnect();controls.dispose();disposeTree(scene);studio.dispose();renderer.dispose();renderer.domElement.remove();};
  },[]);
  return <><div ref={host} className="viewer"/>{status&&(props.mode==='all'||props.mode==='preheat'||status.includes('WebGL'))&&<span role="status" className="viewer-status">{status}</span>}</>;
}
