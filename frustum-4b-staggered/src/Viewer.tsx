import {useEffect,useRef,useState} from 'react'
import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {createStudio} from './finishes'
import {createFront} from './front'
import {buildModule,pipes} from './assembly'
import {createFields} from './plateFields'
import {headers} from './headers'
import {createDetail} from './stacks'
import {createMixer} from './mixer'
import {paths} from './paths'
import {circuit} from './circuit3d'
import {createPickup} from './pickup'
import {createNozzle} from './nozzle'
import {State,advance,base,stages,pack,span,tail} from './design'
const preset=(s:State)=>{
 const {x,r,ro,ri}=stages[s.idx]
 function fit(target:number[],width:number,height:number,angle:number[],horizontal=false){return {target,width,height,angle,horizontal}}
 if(s.mode==='pickup')return s.layers.casing?fit([1960,0,0],807,675,[-.38,.16,1]):fit([2023,0,0],360,268,[-.68,.25,1])
 if(s.lens==='boost')return fit([542,0,0],582,449,[-.2,.14,1])
 if(s.mode==='gas'){
   if(s.lens==='heat')return fit([1950,35,0],710,557,[1,.18,.59])
   if(s.lens==='separator')return fit([1960,76,-46],298,244,[1,.15,.41])
   if(s.lens==='connections')return s.layers.cells?fit([x+40,ri+54,0],260,183,[-.08,.05,1]):fit([x+40,0,0],ro*2.8,ro*2.52,[-.8,.23,1])
   return fit([1388,18,0],1560,760,[.33,.34,1])
 }
 if(s.lens==='holes')return fit([0,54,0],45,30,[-1,.13,.135],true)
 if(s.mode==='cell')return fit([40,54,0],154,175,s.lens==='plate'?[-.34,.16,1]:[-.14,.06,1])
 if(s.lens==='sector')return fit([80,r-11,-16],262,221,[.25,.07,1])
 if(s.lens==='lobes')return fit([31,r,0],216,155,[1,.85,.2])
 if(s.lens==='ring')return fit([80,0,s.half?-45:0],750,730,[-1,.32,.59])
 if(s.mode==='stack')return fit([1430,0,s.half?-54:0],s.lens==='bare'?1330:1780,835,[-.43,.24,1])
 if(s.mode==='return'||s.mode==='flow'&&s.step){
   if(s.step===1||s.lens==='near')return fit([848,102,0],524,325,[-.1,.14,1])
   if(s.lens==='aft')return fit([1998,99,0],451,365,[.15,.14,1])
   return fit([1410,28,-12],1670,801,[-.28,.18,1])
 }
 if(s.mode==='ejector')return fit([x-79,(ro+ri)*.5+9,0],468,300,[.23,.18,1])
 if(s.mode==='flow')return fit([1057,0,0],2464,1640,[-.2,.18,1])
 return s.pose==='iso'?fit([875,-63,s.half?-55:0],2454,1650,[-.57,.32,1]):fit([1032,0,0],2414,1510,[-.5,.3,1])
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
  const aft=new T.Group();aft.position.x=-advance;scene.add(aft)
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
   front.group.visible=v.mode==='overview'||v.mode==='flow'&&!v.step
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
      if(active.current.mode==='overview'&&active.current.lens!=='boost'||active.current.mode==='flow'){w=h=1580}
      else if(active.current.mode==='cell')w=h=178
      else if(active.current.mode==='pickup'&&!active.current.layers.casing)w=h=295
      else w=h=760
    }
    const span=Math.max(h,w/aspect)
    camera.far=Math.max(350,p.width*5)
    camera.left=-span*aspect/2;camera.right=-camera.left;camera.top=span/2;camera.bottom=-camera.top
    camera.updateProjectionMatrix();changed=true
  }
  function orient(v:State){
   const p=preset(v)
   if(!['overview','cell'].includes(v.mode)&&!(v.mode==='flow'&&!v.step)&&!['ring','sector','lobes'].includes(v.lens))p.target[0]-=advance
   const target=new T.Vector3().fromArray(p.target)
   let dir=v.pose==='iso'?p.angle:v.pose==='end'?(v.mode==='gas'?[1,0,0]:[-1,0,0]):[0,0,1]
   if(p.horizontal&&v.pose==='side')dir=[-.36,.05,1]
   if(v.pose==='end'&&v.lens==='lobes')dir=[1,0,0]
   if(v.pose==='end'&&!p.horizontal&&v.lens!=='sector'&&v.lens!=='lobes'&&v.mode!=='cell'){target.z=0;target.y=0}
   if(v.pose==='end'&&v.lens==='sector')target.z=-45
   camera.up.set(0,1,0)
   if(p.horizontal)camera.up.set(0,0,1)
   camera.position.copy(target).addScaledVector(new T.Vector3().fromArray(dir).normalize(),p.width*2.6)
   camera.zoom=1;camera.lookAt(target);controls.target.copy(target)
   controls.update();resize();studio.frameLighting(p.target,p.width,v.mode==='overview');changed=true
  }
  const built=new Map<string,ReturnType<typeof buildModule>>()
  const systems=new Map<string,T.Group>()
  const sets=new Map<string,T.Group>()
  let nozzle:T.Group|undefined,tag='',inlet:T.Group|undefined,position=''
  function hardware(v:State){
    if(nozzle)nozzle.visible=false
    for(const group of sets.values())group.visible=false
    if(inlet)inlet.visible=false
    if(v.mode!=='gas'&&v.lens!=='bare'&&v.layers.pipes){
      const key=[v.half,v.radius,v.offset].join(':')
      if(position!==key||!inlet){
        if(inlet)free(inlet)
        inlet=createPickup(v.half,v.radius,v.offset)
        aft.add(inlet);position=key
      }
      inlet.visible=true
    }
    if(v.mode==='pickup'&&v.layers.casing||v.lens==='assembly'&&v.mode!=='pickup'&&v.mode!=='gas'&&v.mode!=='ejector'||v.lens==='aft'){
      const key=String(v.half)
      if(tag!==key||!nozzle){
        if(nozzle)free(nozzle)
        nozzle=createNozzle(v.half)
        aft.add(nozzle);tag=key
      }
      nozzle.visible=true
    }
    if(v.mode==='gas'||v.layers.lines&&v.mode!=='ejector'&&v.lens!=='bare'){
      const isolated=v.mode==='gas'&&v.lens==='connections'?v.idx:-1
      const cut=v.half&&(v.mode!=='gas'||v.layers.cells)
      const key=cut+':'+isolated
      if(!sets.has(key)){
        const set=circuit(cut,isolated);sets.set(key,set);aft.add(set)
      }
      const set=sets.get(key)!
      set.visible=true
      set.children.forEach((node,i)=>node.visible=v.mode!=='gas'||v.services[i])
    }
  }
  const cacheGroup=new T.Group();aft.add(cacheGroup)
  let special:T.Group|undefined,gas:ReturnType<typeof paths>|undefined
  const grid=new T.GridHelper(6000,80,'#a6bac3','#adbec6')
  grid.material.transparent=true;grid.material.opacity=.21;grid.position.set(tail*.5,-640,0);scene.add(grid)
  function assembly(v:State){
    for(const unit of built.values())unit.g.visible=false
    for(const tube of systems.values())tube.visible=false
    grid.visible=v.mode==='overview'&&v.lens!=='boost';updateFront(v)
    if(special){free(special);special=undefined}
    if(gas){gas=undefined;pen.clearRect(0,0,trace.width,trace.height)}
    if(['assembly','bare','near','aft','boost','heat','separator','connections'].includes(v.lens)){
      hardware(v)
      for(const [i,st] of stages.entries()){
        if(v.mode==='gas'&&(!v.layers.cells||v.lens==='connections'&&i!==v.idx)||v.lens==='boost'&&i>0||v.mode==='pickup'&&(!v.layers.casing||i<3))continue
        if(v.mode==='ejector'&&i!==v.idx&&(i!==v.idx-1||!v.half))continue
        const key=[i,v.half,i>=3&&v.cool].join('-')
        let u=built.get(key)
        if(!u){u=buildModule(i,v.half,v.cool);u.g.position.x=st.x-pack;cacheGroup.add(u.g);built.set(key,u)}
        u.g.visible=true;u.hood.visible=v.layers.casing;u.stack.visible=v.layers.cells;u.mixer.visible=v.layers.mix&&!(v.mode==='ejector'&&i!==v.idx);if(v.mode==='ejector'&&i!==v.idx)u.hood.visible=false
        if(u.skin)u.skin.visible=v.layers.casing
        if(v.mode==='gas'){u.hood.visible=false;u.mixer.visible=false}
        if(v.lens==='bare'){u.hood.visible=false;u.mixer.visible=false;u.stack.visible=true}
      }
      if(v.layers.pipes&&v.lens!=='bare'&&v.mode!=='gas'){
       const alone=v.mode==='pickup'&&!v.layers.casing&&!v.layers.lines
       const style=[v.half,alone].join(':')
       if(!systems.has(style)){const a=pipes(v.half,alone);systems.set(style,a);aft.add(a)}
       systems.get(style)!.visible=true
      }
    }else{
      if(nozzle)nozzle.visible=false
      if(inlet)inlet.visible=false
      for(const v of sets.values())v.visible=false
      if(v.lens==='plate'||v.lens==='holes'){
        special=createDetail(v.idx,v.lens==='plate')
        const near=special.getObjectByName('邻片');if(near)near.visible=v.lens==='holes'
      }else if(v.lens==='cathode'||v.lens==='anode')special=createFields(v.idx,v.lens==='anode')
      else special=createMixer(v.idx,v.half,v.cool,v.lens==='sector'||v.lens==='lobes'?v.lens:'whole')
      scene.add(special)
    }
    if(v.traces&&(v.half||v.lens==='sector')&&v.mode!=='cell'){
      gas=paths(v)
    }
    changed=true;renderer.shadowMap.needsUpdate=true
  }
  // The four service labels follow the actual ports in the section plane.
  function portLegend(v:State,w:number,h:number){
    if(gas)return
    pen.clearRect(0,0,w,h)
    const single=v.mode==='cell'&&v.lens!=='holes'
    if(!single&&!(v.mode==='gas'&&v.lens==='connections'&&v.layers.cells))return
    const d=camera.getWorldDirection(new T.Vector3())
    if(Math.abs(d.z)<.78||w<310)return
    const st=stages[v.idx]
    const scale=w<600?11:13
    pen.save();pen.font='600 '+scale+'px "Segoe UI","Microsoft YaHei",sans-serif'
    for(const [i,port] of headers.entries()){
      if(!single&&!v.services[i])continue
      const x=port.x+(single?0:st.x-advance),y=port.h-.15*port.x+(single?0:st.ri)
      const p=new T.Vector3(x,y,single?(st.ri+y)*Math.tan(Math.PI/st.n):0).project(camera)
      const u=w*.5*(1+p.x),b=h*.5*(1-p.y)
      const sign=u<w/2?-1:1,active=v.lens==='cathode'?i===0||i===3:v.lens==='anode'?i===1||i===2:true
      const msg=['空气入口','阳极出口','氢气入口','阴极出口'][i],len=pen.measureText(msg).width
      const l=Math.min(w*.162,Math.min(u,w-u)-len-18),top=Math.max(76,Math.min(b,h-78))
      if(l<15||b<24||b>h-24)continue
      const end=u+l*sign,color=active?port.color:'#6c8290'
      pen.beginPath();pen.moveTo(u,b);pen.lineTo(end-9*sign,top);pen.lineTo(end,top)
      pen.lineWidth=1.3;pen.strokeStyle=color;pen.stroke()
      pen.beginPath();pen.arc(u,b,3.1,0,Math.PI*2);pen.fillStyle=color;pen.fill();pen.strokeStyle='#fff';pen.stroke()
      pen.fillStyle='#f7fbfbee';pen.beginPath();pen.roundRect(sign>0?end:end-len-14,top-13,len+14,26,5);pen.fill()
      pen.fillStyle=active?'#204852':'#6c8290';pen.textAlign=sign>0?'left':'right';pen.fillText(msg,end+7*sign,top+4)
    }
    pen.restore()
  }
  const request=()=>{changed=true};controls.addEventListener('change',request)
  const ro=new ResizeObserver(resize);ro.observe(el)
  function tick(now:number){
    frame=requestAnimationFrame(tick)
    const delta=Math.min(110,now-prev);prev=now
    if(document.hidden||!el.clientWidth)return
    const v=active.current
    const mode=old?.mode!==v.mode||old?.idx!==v.idx||old?.lens!==v.lens
    if(mode||old?.layers!==v.layers||old?.half!==v.half||old?.cool!==v.cool||old?.traces!==v.traces||old?.step!==v.step||old?.services!==v.services||old?.radius!==v.radius||old?.offset!==v.offset)assembly(v)
    if(mode||v.mode==='pickup'&&old?.layers.casing!==v.layers.casing||v.lens==='connections'&&old?.layers.cells!==v.layers.cells||old?.pose!==v.pose||v.mode==='flow'&&old?.step!==v.step||old?.reset!==v.reset||old?.half!==v.half)orient(v)
    if(v.playing&&gas)time+=delta*.001*v.speed
    controls.update()
    if(changed){renderer.render(scene,camera);portLegend(v,el.clientWidth,el.clientHeight);gas?.project(camera,el.clientWidth,el.clientHeight)}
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
