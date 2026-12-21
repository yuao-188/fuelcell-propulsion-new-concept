import {moduleHardware} from './hardware'
import {useEffect,useRef,useState} from 'react'
import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'
import {createStudio} from './finishes'
import {createFront} from './front'
import {buildModule,pipes,tailDuct,bypassBay} from './assembly'
import {headersFor} from './headers'
import {createMixer} from './mixer'
import {paths} from './paths'
import {circuit,intakeConnection} from './circuit3d'
import {createNozzle} from './nozzle'
import {State,base,stages,end,tail,compressor} from './design'
const preset=(s:State)=>{
 const {x,r,frontRo:ro,midR,span,start,pack,lead,hoodLead}=stages[s.idx]
 const fit=(target:number[],width:number,height:number,angle:number[]=[-.35,.23,1])=>({target,width,height,angle})
 switch(s.mode){
  case 'front':
   if(s.lens==='join')return fit([stages[0].x/2,0,0],stages[0].x+66,466,[-.12,.095,1])
   if(s.lens==='buffer')return fit([(base+stages[0].x)/2,0,0],254,237,[-.29,.15,1])
   if(s.lens==='wheel')return fit([compressor.eye+(s.layers.compressorCase?49:28),0,0],266,s.layers.compressorCase?240:177,[-1.24,.31,1])
   if(s.lens==='fan')return fit([220,0,0],1510,1590,[1,.25,.68])
   return fit([stages[0].x/2,0,0],1370,1530,[.87,.26,1])
  case 'pair':return fit([(base+stages[1].end)/2,0,s.half?-24:0],825,529,[-.29,.19,1])
  case 'single':return s.lens==='split'?fit([x+span/2+3,midR,0],39,24,[-.15,.18,1]):fit([x+span/2,0,0],ro*3.49,ro*2.61,[-.72,.24,1])
  case 'gas':
   if(s.lens==='separator')return fit([tail+90,0,-30],408,286,[.44,.18,1])
   if(s.lens==='connections')return s.layers.cells?fit([x+span/2,midR,0],span*1.87,Math.max(245,ro*1.18),[-.056,.065,1]):fit([x+span/2,0,0],ro*3.5,ro*2.65,[-.9,.23,1])
   return fit([(base+end)/2,0,0],1830,730,[.38,.25,1])
  case 'heat':
   if(s.lens==='web')return fit([tail+46,0,0],720,660,[1,.15,.4])
   return fit([tail+8,0,0],797,665,[-.55,.23,1])
  case 'ejector':
   if(s.lens==='drive')return fit([77,103,-9],176,114,[-.075,.16,1])
   if(s.lens==='sector'&&s.idx>=1)return fit([(pack-hoodLead)/2,ro*.5+24,-13],pack+76,ro+12,[.09,.12,1])
   if(s.lens==='sector')return fit([(pack+lead-hoodLead)/2,midR+(s.idx===3?6:1),-4],pack*1.64+hoodLead,ro+20,[.09,.11,1])
   if(s.lens==='lobes')return fit([lead+stages[s.idx].foilLength*.6,r-5,0],244,182,[1,.62,.32])
   if(s.lens==='ring')return fit([(pack+lead-hoodLead)/2,0,s.half?-40:0],680,615,[-1,.26,.55])
   if(s.idx>=2)return fit([start+pack*.37,ro*.5+23,-12],pack+160,ro+28,[.055,.08,1])
   if(hoodLead)return fit([start+(pack-hoodLead)/2,115,-12],pack+156,ro+34,[.055,.08,1])
   return fit([start+pack/2,midR-9,-12],pack+260,ro+76,[.1,.14,1])
  case 'return':

   if(s.lens==='near')return fit([base+76,133,0],336,244,[.06,.085,1])
   if(s.lens==='split')return fit([stages[0].end+58,127,0],232,178,[.05,.082,1])
   return fit([base+237,0,-34],640,520,[-.13,.15,1])
  case 'flow':
   if(s.step===1)return fit([base+219,118,0],571,319)
   if(s.step===2)return fit([(base+tail)/2,0,0],1490,650)
   if(s.step===3)return fit([tail+22,0,0],816,645)
   return fit([(base+end)/2,0,0],1740,715)
  default:return s.pose==='iso'?fit([end*.45,26,-20],end+380,1575,[-.48,.23,1]):fit([end/2,24,0],end+230,1510)
 }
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
  renderer.domElement.setAttribute('aria-label','FC110 四级环形燃料电池发动机三维视图')
  const trace=document.createElement('canvas')
  trace.style.pointerEvents='none';el.appendChild(trace)
  const pen=trace.getContext('2d')!
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.1,50000)
  const aft=new T.Group();scene.add(aft)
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
   const full=v.mode==='overview'||v.mode==='front'
   const showBoost=v.mode==='pair'||v.mode==='return'||v.mode==='flow'||(v.mode==='gas'&&v.lens==='assembly'&&v.services[0])
   front.group.visible=full||showBoost
   if(!front.group.visible)return
   const isolated=v.lens==='wheel'||v.lens==='buffer'
   const focus=v.lens==='join'||isolated
   front.setSection(v.half)
   const l=v.layers
   front.setLayers({...l,nacelle:full&&!focus&&l.nacelle,fan:full&&!isolated&&l.fan,
      stator:full&&!focus&&l.stator,motor:full&&!isolated&&l.motor,adapter:full&&!isolated&&l.adapter,
      inlet:full&&v.lens!=='wheel'&&l.inlet,compressor:l.compressor&&(full||v.mode!=='pair'||v.services[0]),
      compressorCase:l.compressorCase&&(full||v.mode!=='pair'||v.services[0])})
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
    if(active.current.pose==='end'){
      const {mode,lens}=active.current
      w=h=mode==='overview'||mode==='front'&&!['wheel','join','buffer'].includes(lens)?1570:mode==='front'?lens==='buffer'||lens==='wheel'?240:450:mode==='gas'&&lens==='separator'?280:620
    }
    const span=Math.max(h,w/aspect)
    camera.far=Math.max(350,p.width*5)
    camera.left=-span*aspect/2;camera.right=-camera.left;camera.top=span/2;camera.bottom=-camera.top
    camera.updateProjectionMatrix();changed=true
  }
  function orient(v:State){
   const p=preset(v)
   const target=new T.Vector3().fromArray(p.target)
   let dir=v.pose==='iso'?p.angle:v.pose==='end'?(v.mode==='gas'||v.mode==='heat'?[1,0,0]:[-1,0,0]):[0,0,1]
   if(v.pose==='end'&&v.lens==='lobes')dir=[1,0,0]
   if(v.pose==='end'){target.z=0;target.y=0}
   camera.up.set(0,1,0)
   camera.position.copy(target).addScaledVector(new T.Vector3().fromArray(dir).normalize(),p.width*2.6)
   camera.zoom=1;camera.lookAt(target);controls.target.copy(target)
   controls.update();resize();studio.frameLighting(p.target,p.width,v.mode==='overview');changed=true
  }
  const built=new Map<string,ReturnType<typeof buildModule>>()
  const cache=new Map<string,T.Group>()
  function cached(key:string,build:()=>T.Group){
    let g=cache.get(key)
    if(!g){g=build();cache.set(key,g);aft.add(g)}
    g.visible=true;return g
  }
  const grid=new T.GridHelper(6550,90,'#a6bac3','#adbec6')
  grid.material.transparent=true;grid.material.opacity=.19;grid.position.set(tail*.5,-644,0);scene.add(grid)
  let gas:ReturnType<typeof paths>|undefined
  function assembly(v:State){
    for(const u of built.values())u.g.visible=false
    for(const a of cache.values())a.visible=false
    grid.visible=v.mode==='overview';updateFront(v)
    gas=undefined;pen.clearRect(0,0,trace.width,trace.height)
    const {mode,lens,half,layers:l,idx}=v
    const pair=mode==='pair',single=mode==='single',gasView=mode==='gas',heat=mode==='heat',rec=mode==='return',flow=mode==='flow'
    const installed=mode==='overview'||flow
    if(mode==='ejector'&&lens==='assembly'&&idx>=1&&l.pipes)cached('bay'+idx+half,()=>bypassBay(idx,half))
    const special=mode==='ejector'&&lens!=='assembly'
    if(special){
      const key=['mixer',idx,lens==='drive'?'sector':lens,half].join()
      const m=cached(key,()=>createMixer(idx,half,lens==='ring'?'whole':lens==='lobes'?'lobes':'sector').group)
      m.children[0].visible=l.mix;m.children[1].visible=l.pipes;m.children[2].visible=l.casing
      if(m.userData.link)m.userData.link.visible=l.pipes&&l.mix
    }else if(mode==='front'&&(lens==='join'||lens==='buffer')){
      if(l.pipes)cached('corejoin'+half,()=>pipes(half,'join'))
      if(l.lines)cached('inlet'+half,()=>intakeConnection(half))
      if(l.casing)cached('first-inlet'+half,()=>{const m=createMixer(0,half);m.hood.add(moduleHardware(0,half));m.group.position.x=base;return m.group})
    }else if(mode==='front'&&lens==='assembly'){
      cached('corejoin'+half,()=>pipes(half,'join'));cached('inlet'+half,()=>intakeConnection(half))
      cached('first-inlet'+half,()=>{const m=createMixer(0,half);m.hood.add(moduleHardware(0,half));m.group.position.x=base;return m.group})
    }else if(mode!=='front'){
      if((installed||heat&&lens!=='web')&&l.nozzle)cached('exit'+half,()=>createNozzle(half))
      if(l.tailDuct&&(installed||heat&&lens==='assembly'))cached('duct'+half,()=>tailDuct(half))
      const rear=heat||flow||gasView&&lens==='separator'
      if(flow||single&&lens!=='split'||pair||gasView||heat||(installed||rec)&&l.lines){
       const first=heat&&lens==='assembly'?-3:rear?-2:pair||rec?0:single||gasView&&lens==='connections'?idx:-1
       const last=pair?1:first
       const cut=half&&(!gasView||l.cells)
       const set=cached(['gas',cut,first,last,single].join(),()=>circuit(cut,first,last,single))
       set.children.forEach((c,i)=>c.visible=flow?i===4:v.services[i])
      }
      if(flow)cached('inlet'+half,()=>intakeConnection(half))
      if(l.pipes&&(installed||rec||pair||heat&&lens!=='web')){
        const extent=pair?'pair':heat?'heat':rec?'short':'full'
        cached('core'+extent+half,()=>pipes(half,extent))
      }
      for(const [i,st] of stages.entries()){
        if(pair&&i>1||single&&i!==idx||rec&&i>1||heat&&(lens!=='assembly'||i!==3))continue
        if(gasView&&(!l.cells||lens==='connections'&&i!==idx||lens==='separator'))continue
        if(mode==='ejector'&&i!==idx&&i!==idx-1)continue
        const key=[i,half].join()
        let u=built.get(key)
        if(!u){u=buildModule(i,half);aft.add(u.g);built.set(key,u)}
        u.g.visible=true
        const pk=pair?v.packs[i]:null
        const isolated=single||gasView||heat||mode==='ejector'&&i!==idx
        const mix=!isolated&&l.mix
        u.stack.visible=pk?pk.body:l.cells&&!(rec&&i===1)
        u.hood.visible=pk?pk.fairing:!isolated&&l.casing
        u.duct.visible=pk?pk.duct:mix
        u.foil.visible=pk?pk.foil:mix
        const transparent=single&&v.transparent
        if(!!u.stack.userData.transparent!==transparent){
          u.stack.userData.transparent=transparent
          u.stack.traverse(mesh=>{
           if(!(mesh instanceof T.Mesh))return
           for(const mat of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
            mat.transparent=transparent;mat.opacity=transparent?.15:1;mat.depthWrite=!transparent;mat.needsUpdate=true
           }
          })
        }
      }
    }
    if(v.traces&&half&&(flow||rec))gas=paths(v)
    adjust(v)
    changed=true;renderer.shadowMap.needsUpdate=true
  }
  function adjust(v:State){
    const update=(g:T.Group)=>{
      if(g.visible&&g.userData.setOpening){
        const i=stages.findIndex(d=>d.start===g.userData.start)
        if(i===1)g.userData.setOpening(v.firstGate)
        else if(i>=2)g.userData.setOpening(v.openings[i-2])
      }
    }
    for(const u of built.values())update(u.g)
    for(const m of cache.values())update(m)
    changed=true
    renderer.shadowMap.needsUpdate=true
  }
  // The four service labels follow the actual ports in the section plane.
  function portLegend(v:State,w:number,h:number){
    if(gas)return
    pen.clearRect(0,0,w,h)
    if(!(v.mode==='gas'&&v.lens==='connections'&&v.layers.cells))return
    const d=camera.getWorldDirection(new T.Vector3())
    if(Math.abs(d.z)<.78||w<310)return
    const st=stages[v.idx]
    const scale=w<600?11:13
    pen.save();pen.font='600 '+scale+'px "Segoe UI","Microsoft YaHei",sans-serif'
    for(const [i,port] of headersFor(v.idx).entries()){
      if(!v.services[i])continue
      const x=port.x+st.x, depth=st.ro-st.ri-port.h
      const y=port.h>depth?st.outerAt(port.x)-depth:st.innerAt(port.x)+port.h
      const p=new T.Vector3(x,y,0).project(camera)
      const u=w*.5*(1+p.x),b=h*.5*(1-p.y)
      const sign=u<w/2?-1:1
      const msg=['空气入口','阳极出口','氢气入口','阴极出口'][i],len=pen.measureText(msg).width
      const l=Math.min(w*.162,Math.min(u,w-u)-len-18),top=Math.max(76,Math.min(b,h-78))
      if(l<15||b<24||b>h-24)continue
      const end=u+l*sign,color=port.color
      pen.beginPath();pen.moveTo(u,b);pen.lineTo(end-9*sign,top);pen.lineTo(end,top)
      pen.lineWidth=1.3;pen.strokeStyle=color;pen.stroke()
      pen.beginPath();pen.arc(u,b,3.1,0,Math.PI*2);pen.fillStyle=color;pen.fill();pen.strokeStyle='#fff';pen.stroke()
      pen.fillStyle='#f7fbfbee';pen.beginPath();pen.roundRect(sign>0?end:end-len-14,top-13,len+14,26,5);pen.fill()
      pen.fillStyle='#204852';pen.textAlign=sign>0?'left':'right';pen.fillText(msg,end+7*sign,top+4)
    }
    pen.restore()
  }
  const request=()=>{changed=true};controls.addEventListener('change',request)
  const ro=new ResizeObserver(resize);ro.observe(el)
  function tick(now:number){
    frame=requestAnimationFrame(tick)
    const delta=Math.max(0,Math.min(110,now-prev));prev=now
    if(document.hidden||!el.clientWidth)return
    const v=active.current
    const mode=old?.mode!==v.mode||old?.idx!==v.idx||old?.lens!==v.lens
    if(mode||old?.packs!==v.packs||old?.transparent!==v.transparent||old?.layers!==v.layers||old?.half!==v.half||old?.traces!==v.traces||old?.step!==v.step||old?.services!==v.services)assembly(v)
    else if(old?.openings!==v.openings||old?.firstGate!==v.firstGate){
      adjust(v)
      if(gas)gas=paths(v)
    }
    if(mode||v.lens==='wheel'&&old?.layers!==v.layers||v.lens==='connections'&&old?.layers.cells!==v.layers.cells||old?.pose!==v.pose||v.mode==='flow'&&old?.step!==v.step||old?.reset!==v.reset||old?.half!==v.half)orient(v)
    if(v.playing&&gas)time+=delta*.001*v.speed
    controls.update()
    if(changed){
      const density=renderer.domElement.height*camera.zoom/(camera.top-camera.bottom)
      for(const u of built.values())if(u.g.visible&&u.stack.visible)u.stack.setScaleDetail(density)
      renderer.render(scene,camera);portLegend(v,el.clientWidth,el.clientHeight);gas?.project(camera,el.clientWidth,el.clientHeight)
    }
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


