import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createStudio } from './finishes';
import { createStacks, STAGES, inletHoodRadius } from './stacks';
import { createFront, coneRadiusAt, coneFinHeightAt } from './front';
import { createCell, createFlow, createPreheatFlow } from './demos';

export type Mode = 'all'|'cell'|'pair'|'preheat';
export type Pose = 'perspective'|'side'|'end';
export type Layers = {nacelle:boolean; compressorCase:boolean; stacks:boolean; hood:boolean; pipes:boolean};
type Props = {mode:Mode; pose:Pose; section:boolean; travel:number; layers:Layers; reset:number; playing:boolean; marks:boolean};
type Anchor = {text:string;point:THREE.Vector3};
const stageNames=['一级','二级','三级','四级','五级'];
const svgNS = 'http://www.w3.org/2000/svg';
const description = (text:string,x:number,y:number,z:number):Anchor=>({text,point:new THREE.Vector3(x,y,z)});
const cameraPresets:Record<Mode,{target:number[];width:number;height:number;angle:number[]}> = {
  all:{target:[1020,0,0],width:2530,height:1250,angle:[-.42,.31,1]},
  preheat:{target:[578,18,0],width:920,height:565,angle:[.55,.78,.86]},
  pair:{target:[954,0,0],width:740,height:560,angle:[.27,.31,1]},
  cell:{target:[0,8,0],width:350,height:245,angle:[.32,.36,1]}
};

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
    const detailFin = detail.anchors.find(anchor=>anchor.moving)!;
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
    const svg=document.createElementNS(svgNS,'svg');svg.setAttribute('class','overlay');svg.setAttribute('aria-hidden','true');element.append(svg);
    let annotations:{anchor:Anchor;path:SVGPathElement;dot:SVGCircleElement;text:SVGTextElement}[]=[];
    let width=0,height=0;
    function resize(){
      width=element.clientWidth;height=element.clientHeight;
      if(width<1||height<1)return;
      renderer.setPixelRatio(pixelRatio());renderer.setSize(width,height,false);
      svg.setAttribute('viewBox','0 0 '+width+' '+height);
      const p=cameraPresets[latest.current.mode],aspect=width/height;
      const span=Math.max(p.height,p.width/aspect);
      camera.left=-span*aspect/2;camera.right=span*aspect/2;camera.top=span/2;camera.bottom=-span/2;
      camera.updateProjectionMatrix();refresh=true;
    }
    function setCamera(p:Props){
      const data=cameraPresets[p.mode];
      const dir=new THREE.Vector3().fromArray(p.pose==='perspective'?data.angle:p.pose==='side'?[0,0,1]:[-1,0,0]);
      controls.reset();
      const target=new THREE.Vector3().fromArray(data.target);
      controls.target.copy(target);
      camera.position.copy(target).addScaledVector(dir.normalize(),data.width*2.3);
      camera.up.set(0,1,0);camera.zoom=1;resize();camera.lookAt(target);controls.update();
    }
    function makeLabels(mode:Mode,layers:Layers) {
      let defs:Anchor[]=[];
      if(mode==='all' && layers.stacks) defs=STAGES.map((s,i)=>description(stageNames[i],s.front+.5*s.length,-s.outerRear,0));
      if(mode==='cell') defs=detail.anchors;
      if(mode==='pair'){
        const finX=(STAGES[0].finFront+STAGES[0].finRear)/2;
        defs=[description('一级活动翅片',finX,0,0),description('二级固定进气罩',980,inletHoodRadius(STAGES[0],980),0),description('一级堆内排气',978,71,4)];
      }
      if(mode==='preheat'){
        const x=557,angle=-Math.PI/28,r=coneRadiusAt(x)+coneFinHeightAt(x);
        const motorAngle=-4*2*Math.PI/28;
        defs=[description('主电机散热翅片',353,165*Math.cos(motorAngle),165*Math.sin(motorAngle)),description('锥壳固定翅片',x,r*Math.cos(angle),r*Math.sin(angle)),description('一级冷却入口',700,96,0)].filter((_,i)=>i!==1||layers.compressorCase);
      }
      svg.replaceChildren();
      annotations=defs.map(anchor=>{
        const path=document.createElementNS(svgNS,'path'),dot=document.createElementNS(svgNS,'circle'),text=document.createElementNS(svgNS,'text');
        dot.setAttribute('r','2.6');text.textContent=anchor.text;svg.append(path,dot,text);
        return {anchor,path,dot,text};
      });
    }
    const v=new THREE.Vector3();
    function drawLabels(p:Props){
      svg.style.display=p.marks?'block':'none';
      if(!p.marks||!width||!height)return;
      if(p.mode==='pair' && annotations.length){
        const point=annotations[0].anchor.point, s=STAGES[0], angle=-2*Math.PI/s.count;
        const anchor=detailFin.point;
        const r=(s.outerFront+s.innerFront+s.outerRear+s.innerRear)/4+anchor.y;
        point.set((s.front+s.rear)/2+anchor.x, r*Math.cos(angle)-anchor.z*Math.sin(angle), r*Math.sin(angle)+anchor.z*Math.cos(angle));
      }
      const points=annotations.map((a,i)=>{
        v.copy(a.anchor.point).project(camera);
        return {a,i,x:(v.x+1)*width/2,y:(1-v.y)*height/2};
      });
      // End views superimpose the five axial stations, so label the exposed end only.
      const atEnd=p.mode==='all'&&Math.abs(camera.getWorldDirection(v).x)>.90;
      const sorted=[...points].sort((a,b)=>a.x-b.x);
      for(const item of points){
        const {a,i,x,y}=item;
        const visible=x>=3&&x<=width-3&&y>=25&&y<=height-25&&(!atEnd||i===0);
        for(const n of [a.path,a.dot,a.text]) n.style.display=visible?'':'none';
        if(!visible)continue;
        let tx=x,ty=y+40,align='middle';
        if(p.mode==='all'){ty=Math.min(height-55,y+Math.max(24,height*.055));}
        else {
          const order=sorted.indexOf(item);
          const split=Math.max(1,Math.min(points.length-1,sorted.filter(p=>p.x<width/2).length));
          const left=order<split;
          const side=sorted.filter((_,j)=>(j<split)===left).sort((a,b)=>a.y-b.y);
          const idx=side.indexOf(item);
          tx=left?Math.max(14,width*.035):Math.min(width-14,width*.965);
          ty=height*(.25+(.53*(idx+.5)/side.length));align=left?'start':'end';
        }
        const len=p.mode==='all'?0:a.anchor.text.length*(width<550?10:12)+3;
        const endpoint=align==='start'?tx+len:align==='end'?tx-len:tx;
        const knee=p.mode==='all'?endpoint:endpoint+(align==='start'?9:-9);
        a.path.setAttribute('d',`M ${x} ${y} L ${knee} ${ty-5} L ${endpoint} ${ty-5}`);
        a.dot.setAttribute('cx',String(x));a.dot.setAttribute('cy',String(y));
        a.text.setAttribute('x',String(tx));a.text.setAttribute('y',String(ty));a.text.setAttribute('text-anchor',align);
      }
    }
    let elapsed=0,prev=performance.now(),lastAnimated=0,slowFrames=0;
    function reduceRenderCost(p:Props){
      economy=true;
      studio.useEconomy();
      studio.frameLighting(cameraPresets[p.mode].target,cameraPresets[p.mode].width,p.mode==='all');
      controls.enableDamping=false;
      resize();refresh=true;
    }
    function render(now:number) {
      frame=requestAnimationFrame(render);
      const frameTime=now-prev;prev=now;
      if(document.hidden)return;
      const p=latest.current,modeChanged=last?.mode!==p.mode;
      const changed=last!==p;
      if(modeChanged){
        const preset=cameraPresets[p.mode];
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
        makeLabels(p.mode,p.layers);
      }
      if(modeChanged||last?.travel!==p.travel){stacks.setTravel(p.travel); detail.setTravel(p.travel);}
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
        if(changed||moved||refresh)drawLabels(p);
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
    return ()=>{live=false;cancelAnimationFrame(frame);observer.disconnect();controls.dispose();disposeTree(scene);studio.dispose();renderer.dispose();svg.remove();renderer.domElement.remove();};
  },[]);
  return <><div ref={host} className="viewer"/>{status&&(props.mode==='all'||props.mode==='preheat'||status.includes('WebGL'))&&<span role="status" className="viewer-status">{status}</span>}</>;
}
