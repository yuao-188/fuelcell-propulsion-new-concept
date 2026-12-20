import * as T from 'three'
import {drive} from './design'

type Pt=[number,number]
type Turned=(path:Pt[],half:boolean)=>T.BufferGeometry
const {vents,front,rear,slotLo,slotHi}=drive
const pitch=2*Math.PI/vents
const plate=15
const left=front+plate,right=rear-plate

// Extrude the actual metal, with twelve rounded ports clocked between the
// section meridians. The same profile runs through both end bells and the
// gold body. The diametral cut is one uninterrupted solid face.
function ventedBlank(x:number,end:number,r:number,half:boolean){
 const shape=new T.Shape()
 for(let k=0;k<=(half?96:192);k++){
   const a=-Math.PI*k/96
   if(!k)shape.moveTo(r,0)
   else shape.lineTo(r*Math.cos(a),k%96?r*Math.sin(a):0)
 }
 shape.closePath()
 for(let i=0;i<(half?vents/2:vents);i++){
   const a=-(i+.5)*pitch,c=Math.cos(a),s=Math.sin(a)
   const slot=new T.Path()
   const corners=[[slotHi-4.3,4],[slotLo+4.2,4],[slotLo+4.2,-4],[slotHi-4.3,-4]]
   corners.forEach(([y,z],j)=>{
     for(let k=0;k<=8;k++){
       const t=(j+k/8)*Math.PI/2,b=y+4*Math.cos(t),w=z+4*Math.sin(t)
       const u=b*c-w*s,v=b*s+w*c
       if(!j&&!k)slot.moveTo(u,v)
       else slot.lineTo(u,v)
     }
   })
   slot.closePath()
   shape.holes.push(slot)
 }
 const geom=new T.ExtrudeGeometry(shape,{depth:end-x,bevelEnabled:false})
 const basis=new T.Matrix4().makeBasis(new T.Vector3(0,1,0),new T.Vector3(0,0,1),new T.Vector3(1,0,0))
 geom.applyMatrix4(basis.setPosition(x,0,0))
 // Smooth just the barrel, retaining flat machined sections and flat ends.
 const p=geom.getAttribute('position'),n=geom.getAttribute('normal')
 for(let j=0;j<p.count;j++)if(Math.abs(n.getX(j))<.1&&Math.abs(n.getY(j))>.0001&&Math.hypot(p.getY(j),p.getZ(j))>r-.01)
   n.setXYZ(j,0,p.getY(j)/r,p.getZ(j)/r)
 return geom
}


// Map only the planar cut. The turned OD, vent walls and curved nose all
// sample the white gutter, so the machining marks cannot wrap over an edge.
export function millFinish(whole:T.BufferGeometry,cut:T.BufferGeometry,m:T.MeshStandardMaterial,a:number,b:number,r:number){
 const w=256,h=512,data=new Uint8Array(w*h*4)
 let seed=101
 const rand=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296-.5
 for(let y=0;y<h;y++){
   const line=rand()*10,v=(y+.5)/h
   for(let x=0;x<w;x++){
     const u=(x-8+.5)/(w-16)
     const s=v+.09*u
     const contact=Math.min((b-a)*Math.min(u,1-u),2*r*Math.min(v,1-v))
     const gain=184+41*Math.exp(-(((s-.73)/.25)**2))+20*v+line+rand()*15
     const c=x<6||x>=w-6?255:Math.max(80,Math.min(255,gain-61*Math.exp(-Math.max(0,contact)/2)))
     const j=(y*w+x)*4
     data[j]=data[j+1]=data[j+2]=c;data[j+3]=255
   }
 }
 const map=new T.DataTexture(data,w,h)
 map.generateMipmaps=true;map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter
 map.needsUpdate=true
 m.map=map
 for(const g of [whole,cut]){
   const pos=g.getAttribute('position'),norm=g.getAttribute('normal')
   const uv=new T.BufferAttribute(new Float32Array(2*pos.count),2)
   if(g===cut)for(let i=0;i<pos.count;i++){
     if(Math.abs(pos.getZ(i))<.001&&Math.abs(norm.getZ(i))>.9999)
       uv.setXY(i,(8+(w-16)*(pos.getX(i)-a)/(b-a))/w,.5+.5*pos.getY(i)/r)
   }
   g.setAttribute('uv',uv)
 }
}

export function createDrive(motor:T.Group,turned:Turned){
 const updates:((half:boolean)=>void)[]=[]
 const mat=(color:string,finish:string)=>{
   const m=new T.MeshStandardMaterial({color,roughness:.3,metalness:.78,side:T.DoubleSide})
   m.userData={finish}
   return m
 }
 const silver=mat('#c1d2de','motor-machined-endcaps')
 const alloy=mat('#899eac','motor-rotor-steel')
 const dark=mat('#203441','dark-gasket')
 const gold=mat('#cea55c','motor-stator-housing')
 function add(name:string,build:(half:boolean)=>T.BufferGeometry,m:T.MeshStandardMaterial){
   const full=build(false),cut=build(true),o=new T.Mesh(full,m)
   if(m===gold)millFinish(full,cut,m,left,right,144)
   o.name=name;o.userData={id:name,finish:m.userData.finish};motor.add(o)
   updates.push(h=>o.geometry=h?cut:full)
 }
 const form=(name:string,path:Pt[],m:T.MeshStandardMaterial)=>add(name,h=>turned(path,h),m)
 const band=(name:string,x:number,to:number,r:number,R:number,m:T.MeshStandardMaterial)=>
   form(name,[[x,r],[x,R],[to,R],[to,r]],m)

 // Only the short, external coupling spans the gap to the fan hub.
 form('风扇输出法兰',[[210,0],[210,52],[211,53],[216.5,53],[218,51.5],[218,35],[222,31],[225,31],[225,0]],alloy)
 form('端盖联接盘',[[225,0],[225,31],[228,31],[233,27],[241,27],[244,33],[247,33],[248,32],[248,0]],silver)
 band('联接盘止口',223,227,31,32.3,dark)
 add('主电机实心筒体',h=>ventedBlank(left,right,144,h),gold)
 for(const x of [front,right]){
   const label=x===front?'前':'后', end=x+plate, shoulder=x===front?end-2:x+2
   add(label+'端盖与通风窗',h=>ventedBlank(x,end,124,h),silver)
   form(label+'端盖外缘',[[x,124],[x,148.5],[x+1.5,150],[end-1.5,150],[end,148.5],[end,124]],silver)
   band(label+'盖定位台肩',x+4,x+11,150,151,alloy)
   band(label+'盖结合缝',shoulder-.55,shoulder+.55,150,150.3,dark)
   // The bolt land stands just proud of the end bell and seats the washers.
   const b=x===front?front:rear,sg=x===front?-1:1
   form(label+'盖螺栓座',[[b,126],[b+sg*1.3,127.3],[b+sg*1.3,140],[b,141.3]],alloy)
   const at=x===front?left:right,sign=x===front?1:-1
   band(label+'端绝缘垫',Math.min(at,at+sign*1.2),Math.max(at,at+sign*1.2),144,146,dark)
   form(label+'端止口压圈',[[at+sign*1.2,144],[at+sign*1.2,146],[at+sign*3.8,146],[at+sign*5.6,144]],alloy)
 }
 return (half:boolean)=>updates.forEach(fn=>fn(half))
}
