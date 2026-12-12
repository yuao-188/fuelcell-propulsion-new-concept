import {useEffect,useRef,useState} from 'react'
import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {createStudio} from './finishes'
import {createFront} from './front'
import {buildModule,pipes,envelope} from './assembly'
import {createDetail} from './stacks'
import {createMixer} from './mixer'
import {paths} from './paths'
import {State,base,stages,pack,tail} from './design'
const preset=(s:State)=>{
 const {x,r,ro,ri}=stages[s.idx]
 function fit(target:number[],width:number,height:number,angle:number[],horizontal=false){return {target,width,height,angle,horizontal}}
 if(s.lens==='holes')return fit([2,120,0],30,18,[-1,.07,.20],true)
 if(s.lens==='plate')return fit([23,120,0],272,108,[-1,.075,1.04],true)
 if(s.lens==='sector')return fit([211,r-13,-88],496,180,[.33,.04,1])
 if(s.lens==='lobes')return fit([52,r-12,0],492,220,[1,.63,.10])
 if(s.lens==='ring')return fit([208,0,s.half?-100:0],1730,1420,[-1,.32,.59])
 if(s.mode==='stack')return fit([x+pack+146,0,s.half?-220:0],1350,ro*2.5,[-.52,.22,1])
 if(s.mode==='flow'&&s.step===1)return fit([base+311,390,-14],1210,545,[.1,.13,1])
 if(!s.half&&s.lens==='assembly'&&(s.mode==='return'||s.mode==='ejector'))return fit([x+370,0,0],1700,1540,[-.62,.35,1])
 if(s.mode==='return')return fit([base+345,382,-18],1050,562,[.12,.13,1])
 if(s.mode==='ejector')return fit([x+266,(ro+ri)*.5+60,0],1200,565,[.13,.105,1])
 return fit([2520,0,s.half?-93:0],5500,1910,[-.54,.35,1])
}
function free(g:T.Object3D){
 const mats=new Set<T.Material>(),geos=new Set<T.BufferGeometry>(),maps=new Set<T.Texture>()
 g.traverse(o=>{
  if(o instanceof T.Mesh||o instanceof T.Line){
    geos.add(o.geometry)
    for(const m of Array.isArray(o.material)?o.material:[o.material]){mats.add(m);if(m.map)maps.add(m.map)}
    if(o instanceof T.InstancedMesh)o.dispose()
  }
 })
 maps.forEach(a=>a.dispose());mats.forEach(a=>a.dispose());geos.forEach(a=>a.dispose());g.removeFromParent()
}
export default function Viewer({s}:{s:State}){
 const host=useRef<HTMLDivElement>(null),active=useRef(s)
 const [error,setError]=useState('')
 useEffect(()=>{active.current=s},[s])
 useEffect(()=>{
  const el=host.current!
  let renderer:T.WebGLRenderer
  try {renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance',alpha:true})}
  catch{setError('三维视图需要 WebGL 2，请启用浏览器硬件加速。气流图仍可使用。');return}
  renderer.localClippingEnabled=true;renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.06
  const gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info')
  const eco=/swiftshader|llvmpipe|software|warp/i.test(String(info&&gl.getParameter(info.UNMASKED_RENDERER_WEBGL)))
  el.appendChild(renderer.domElement)
  renderer.domElement.setAttribute('aria-label','五级燃料电池发动机三维视图')
  const trace=document.createElement('canvas')
  trace.style.pointerEvents='none';el.appendChild(trace)
  const pen=trace.getContext('2d')!
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,50000)
  const studio=createStudio(renderer,scene,el.clientWidth<740,eco)
  const controls=new OrbitControls(camera,renderer.domElement)
  controls.enableDamping=!eco;controls.dampingFactor=.14;controls.minZoom=.27;controls.maxZoom=120;controls.zoomToCursor=true
  let frame=0,changed=true,live=true,old:State|undefined,prev=performance.now(),time=0,paint=0
  let front:Awaited<ReturnType<typeof createFront>>|undefined
  const node=document.getElementById('model-data')
  const src=node?'data:model/gltf-binary;base64,'+node.textContent!.trim():undefined
  createFront(src).then(f=>{
    if(!live){free(f.group);return}
    front=f;scene.add(f.group);studio.finishGroup(f.group);updateFront(active.current);changed=true
  }).catch(e=>{console.error(e);if(live)setError('风扇模型加载失败，请重新打开页面。')})
  function updateFront(v:State){
   if(!front)return
   front.group.visible=v.mode==='overview'||v.mode==='flow'
   front.setSection(v.half);front.setLayers(v.layers)
  }
  function resize(){
    if(!el.clientWidth || !el.clientHeight)return
    const aspect=el.clientWidth/el.clientHeight
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,eco?1:2))
    renderer.setSize(el.clientWidth,el.clientHeight,false)
    const dpi=Math.min(devicePixelRatio||1,2)
    trace.width=el.clientWidth*dpi;trace.height=el.clientHeight*dpi;pen.setTransform(dpi,0,0,dpi,0,0)
    const p=preset(active.current)
    let w=p.width,h=p.height
    if(active.current.pose==='end'&&!p.horizontal&&active.current.lens!=='lobes'){
      if(active.current.mode==='overview'||active.current.mode==='flow'){w=h=1730}
      else if(active.current.mode==='stack'||active.current.lens==='ring')w=h=1520
    }
    const span=Math.max(h,w/aspect)
    camera.far=Math.max(350,p.width*5)
    camera.left=-span*aspect/2;camera.right=-camera.left;camera.top=span/2;camera.bottom=-camera.top
    camera.updateProjectionMatrix();changed=true
  }
  function orient(v:State){
   const p=preset(v)
   const target=new T.Vector3().fromArray(p.target)
   let dir=v.pose==='iso'?p.angle:v.pose==='end'?[-1,0,0]:[0,0,1]
   if(p.horizontal&&v.pose==='side')dir=[-.36,.05,1]
   if(v.pose==='end'&&v.lens==='lobes')dir=[1,0,0]
   if(v.pose==='end'&&(v.mode==='overview'||v.mode==='flow'||v.mode==='stack'||v.lens==='ring'))target.z=0
   if(v.pose==='end'&&v.lens==='sector')target.z=-90
   camera.up.set(0,1,0)
   if(p.horizontal)camera.up.set(0,0,1)
   camera.position.copy(target).addScaledVector(new T.Vector3().fromArray(dir).normalize(),p.width*2.6)
   camera.zoom=1;camera.lookAt(target);controls.target.copy(target)
   controls.update();resize();studio.frameLighting(p.target,p.width,v.mode==='overview');changed=true
  }
  const built=new Map<string,ReturnType<typeof buildModule>>()
  const systems=new Map<boolean,T.Group>(),covers=new Map<boolean,T.Group>()
  const cacheGroup=new T.Group();scene.add(cacheGroup)
  let special:T.Group|undefined,gas:ReturnType<typeof paths>|undefined
  const grid=new T.GridHelper(7500,75,'#a6bac3','#adbec6')
  grid.material.transparent=true;grid.material.opacity=.21;grid.position.set(2445,-694,0);scene.add(grid)
  function assembly(v:State){
    for(const unit of built.values())unit.g.visible=false
    for(const tube of systems.values())tube.visible=false
    for(const cover of covers.values())cover.visible=false
    if(v.mode==='flow'||(v.mode==='overview'&&v.layers.duct)){
      if(!covers.has(v.half)){const a=envelope(v.half);covers.set(v.half,a);scene.add(a)}
      covers.get(v.half)!.visible=true
    }
    grid.visible=v.mode==='overview';updateFront(v)
    if(special){free(special);special=undefined}
    if(gas){gas=undefined;pen.clearRect(0,0,trace.width,trace.height)}
    if(v.lens==='assembly'){
      for(const [i,st] of stages.entries()){
        if(v.mode==='return'&&i!==0||v.mode==='ejector'&&i!==v.idx&&(i!==v.idx-1||!v.half)||v.mode==='stack'&&i!==v.idx)continue
        const key=[i,v.half,i>=3&&v.cool].join('-')
        let u=built.get(key)
        if(!u){u=buildModule(i,v.half,v.cool);u.g.position.x=st.x;cacheGroup.add(u.g);built.set(key,u)}
        u.g.visible=true;u.hood.visible=v.layers.casing;u.stack.visible=v.layers.cells;u.mixer.visible=v.layers.mix
        if(v.mode==='stack'){u.hood.visible=false;u.mixer.visible=false;u.stack.visible=true}
      }
      if(v.layers.pipes&&(v.mode==='overview'||v.mode==='flow')){
       if(!systems.has(v.half)){const a=pipes(v.half);systems.set(v.half,a);scene.add(a)}
       systems.get(v.half)!.visible=true
      }
    }else{
      if(v.lens==='plate'||v.lens==='holes'){
        special=createDetail(v.idx,v.lens==='plate')
        special.getObjectByName('邻片')!.visible=v.lens==='holes'
      }else special=createMixer(v.idx,v.half,v.cool,v.lens==='ring'?'whole':v.lens)
      scene.add(special)
    }
    if(v.arrows&&(v.half||v.lens==='sector')&&!['lobes','plate','holes'].includes(v.lens)){
      gas=paths(v)
    }
    changed=true;renderer.shadowMap.needsUpdate=true
  }
  const request=()=>{changed=true};controls.addEventListener('change',request)
  const ro=new ResizeObserver(resize);ro.observe(el)
  function tick(now:number){
    frame=requestAnimationFrame(tick)
    const delta=Math.min(110,now-prev);prev=now
    if(document.hidden||!el.clientWidth)return
    const v=active.current
    const mode=old?.mode!==v.mode||old?.idx!==v.idx||old?.lens!==v.lens
    if(mode||old?.layers!==v.layers||old?.half!==v.half||old?.cool!==v.cool||old?.arrows!==v.arrows||old?.step!==v.step)assembly(v)
    if(mode||old?.pose!==v.pose||v.mode==='flow'&&old?.step!==v.step||old?.reset!==v.reset||old?.half!==v.half)orient(v)
    if(v.playing&&gas)time+=delta*.001*v.speed
    controls.update()
    if(changed){renderer.render(scene,camera);gas?.project(camera,el.clientWidth,el.clientHeight)}
    if(gas&&(changed||(v.playing&&now-paint>22))){
       gas.update(pen,time,el.clientWidth,el.clientHeight);paint=now
    }
    changed=false
    old=v
  }
  frame=requestAnimationFrame(tick)
  return ()=>{live=false;cancelAnimationFrame(frame);ro.disconnect();controls.dispose();studio.dispose();free(scene);renderer.dispose();renderer.domElement.remove();trace.remove()}
 },[])
 return <div className="canvas" ref={host}>{error&&<div className="error">{error}</div>}</div>
}


