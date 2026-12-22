import * as T from 'three'
import {installDrive,driver} from './actuator'

// In each meridian the two pilot levers and tie rod form a four-bar.
// Angles are measured about the local tangent. Positions here are in mm.
type Point={x:number,r:number}
export const hingeX=3.6, lowerR=67.6, upperX=2.1, vaneEnd=32
const pitch=Math.PI/12, travel=54*Math.PI/180
// The downstroke parks the aft edge just above the exposed plumbing.
// The two leaf lengths differ because the stack diameters increase aft.
export const flapEnd=(mid:number)=>mid<200?53.6:66.1
const armL={x:4.2,r:11.2}
// A longer lever on the larger stage limits the downstroke of its longer
// lobe. The pin centres and the actual fork geometry use this same point.
const upperArm=(mid:number)=>({x:mid<200?18.5:20.75,r:-9.5})
export function blueDrop(x:number){
 const t=Math.max(0,Math.min(1,(x-upperX)/(vaneEnd-upperX)))
 return 4*t*t*(3-2*t)
}
const blueGauge=(x:number)=>1.65-.45*x/vaneEnd
function spin(p:Point,a:number,h:Point){
 const c=Math.cos(a),s=Math.sin(a)
 return {x:h.x+c*p.x-s*p.r,r:h.r+s*p.x+c*p.r}
}
export function motion(mid:number,opening:number){
 const L={x:hingeX,r:lowerR},U={x:upperX,r:mid}
 const armU=upperArm(mid)
 const len=Math.hypot(U.x+armU.x-L.x-armL.x,U.r+armU.r-L.r-armL.r)
 const a=-travel*Math.max(0,Math.min(100,opening))/100
 const lower=spin(armL,a,L),dx=lower.x-U.x,dy=lower.r-U.r
 const arm=Math.hypot(armU.x,armU.r),d=Math.hypot(dx,dy)
 // Choose the same circle-intersection branch throughout the stroke.
 const beta=Math.acos(Math.max(-1,Math.min(1,(arm*arm+d*d-len*len)/(2*d*arm))))
 const b=opening<=0?0:Math.atan2(dy,dx)+beta-Math.atan2(armU.r,armU.x)
 const upper=spin(armU,b,U)
 const tip=swing(vaneEnd,mid-4,U,b)
 // The servo drives an axial unison ring. Its links to the hot-side
 // rockers are pinned at both ends and keep a constant length.
 const pickup=spin(driver.pickup,a,L)
 const ring={x:pickup.x+Math.sqrt(driver.length**2-(pickup.r-driver.axis)**2),r:driver.axis}
 return {L,U,a,b,lower,upper,len,tip,pickup,ring}
}
export function swing(x:number,r:number,center:Point,angle:number){
 return spin({x:x-center.x,r:r-center.r},angle,center)
}

// The hinge barrels, clevises and tie rod share one draw call per rigid part.
const nickel='#cee0e6',steel='#648396',blued='#2c4858',bronze='#cd8741',alloy='#ffe0a1'
function hardware(){
 const pos:number[]=[],rgb:number[]=[],norm:number[]=[]
 function add(geo:T.BufferGeometry,color:string,x:number,y:number,z:number){
   geo.translate(x,y,z)
   const g=geo.index?geo.toNonIndexed():geo,c=new T.Color(color)
   for(let k=0;k<g.attributes.position.count;k++){
     const v=g.attributes.position,n=g.attributes.normal
     pos.push(v.getX(k),v.getY(k),v.getZ(k));norm.push(n.getX(k),n.getY(k),n.getZ(k))
     rgb.push(c.r,c.g,c.b)
   }
   g.dispose();geo.dispose()
 }
 function pin(x:number,y:number,r:number,z:number,l:number,color:string,n=24){
   add(new T.CylinderGeometry(r,r,l,n).rotateX(Math.PI/2),color,x,y,z)
 }
 function bar(y:number,h:number,r:number,color:string,t=r,n=20){
   add(new T.CylinderGeometry(t,r,h,n),color,0,y+h/2,0)
 }
 function ear(points:number[][],z:number){
   const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))
   add(new T.ExtrudeGeometry(shape,{depth:.94,bevelSize:.16,bevelThickness:.12,bevelSegments:2}),steel,0,0,z-.47)
 }
 function finish(){
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
   geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3))
   geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
   return geo
 }
 return {pin,bar,ear,finish}
}
function lever(top:boolean,inner:(x:number)=>number,mid:number){
 const h=hardware(),p=top?upperArm(mid):armL
 for(const s of [-1,1]){
   h.ear(top?[[p.x-1.5,p.r-.35],[p.x+1.4,p.r-.7],
      ...Array.from({length:13},(_,j)=>{
        const x=p.x+3.25-j*.75
        return [x,-blueDrop(x+upperX)-blueGauge(x+upperX)-.16]
      })]:
     [[2.35,4.2],[2.78,11.66],[4.32,12.91],[6.12,12.32],[7.85,11.85],
      ...Array.from({length:13},(_,i)=>{const x=8.4-i*.5;return [x,inner(hingeX+x)-lowerR-.06]})],s*2.23)
 }
 h.pin(p.x,p.r,2.38,0,5.85,steel)
 h.pin(p.x,p.r,1.73,0,6.25,alloy)
 h.pin(p.x,p.r,1.09,0,6.58,blued,6)
 h.pin(0,0,1.94,0,7.6,steel)
 h.pin(0,0,1.38,0,8.1,alloy);h.pin(0,0,.8,0,8.36,blued,6)
 return h.finish()
}
function tieRod(length:number){
 const h=hardware()
 h.bar(2,length-4,1.08,nickel)
 for(const s of [1,-1]){
   const y=s===1?0:length
   h.pin(0,y,2.39,0,2.95,nickel)
   h.bar(s===1?1.7:length-6.3,4.6,1.52,steel)
   for(const [k,c,r,w] of [[5.5,bronze,1.7,1.08],[6.65,blued,1.4,.6],[7.3,nickel,1.56,2.4]] as const)
     h.bar(s===1?k:length-k-w,w,r,c,r,6)
 }
 return h.finish()
}

// The leaf has a constant meridional section. The thin sliding side lands
// follow the local circumference as the tips move to a smaller radius.
function leaf(parent:T.Group,count:number,title:string,base:string,edge:string,
              pivot:Point,length:number,section:(x:number,w:number)=>[number,number],band:'blue'|'lobe'|'lower'='lower'){
 const segments=band==='lobe'?44:band==='lower'?68:28,n=40, pos:number[]=[],colors:number[]=[],idx:number[]=[]
 const verts:{x:number,r:number,c:number,s:number}[]=[]
 function surface(rows:number,cols:number,f:(u:number,v:number)=>[number,number,number],color:string,flip:boolean){
   const k=verts.length,clr=new T.Color(color)
   for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){
     const [x,r,t]=f(i/rows,j/cols)
     verts.push({x:x-pivot.x,r:r-pivot.r,c:Math.cos(t),s:Math.sin(t)})
     pos.push(0,0,0); colors.push(clr.r,clr.g,clr.b)
     if(i&&j){
       const d=k+i*(cols+1)+j,a=d-cols-2,b=a+1,c=d-1
       if(flip)idx.push(a,c,d,a,d,b)
       else idx.push(a,b,d,a,d,c)
     }
   }
 }
 const at=(u:number,v:number,w:number):[number,number,number]=>{
   // Trim the root to its journal. Reuse the same circular contact at
   // every angle instead of embedding a square end in the hinge.
   // Put a valley on the axial section to expose the closest running gap.
   const wave=-Math.cos(2*Math.PI*v)
   let low=pivot.x,high=pivot.x+1.99
   if(band==='lobe')high=vaneEnd
   else for(let i=0;i<16;i++){
     const x=(low+high)/2
     const [lo,hi]=section(x,wave)
     if(Math.hypot(x-pivot.x,lo+(hi-lo)*w-pivot.r)<1.99)low=x
     else high=x
   }
   const x=high+(length-high)*u,[ri,ro]=section(x,wave)
   return [x,ri+(ro-ri)*w,(v-.5)*pitch]
 }
 for(const k of [0,1]){
   surface(segments,n,(u,v)=>at(u,v,k),base,!k)
   surface(segments,1,(u,v)=>at(u,k,v),edge,!!k)
   // The colour boundary is a shared section, with no wall between bands.
   if(band==='lower'||band==='blue'&&!k)surface(k?1:16,n,(u,v)=>at(k,v,u),edge,!!k)
 }
 const g=new T.BufferGeometry(),points=new T.Float32BufferAttribute(pos,3)
 g.setAttribute('position',points);g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(idx)
 const mesh=instances(g,title,parent,count,.49,.33)
 const mx=new T.Matrix4()
 for(let j=0;j<count;j++)mesh.setMatrixAt(j,mx.makeRotationX(-pitch*(j+.5)))
 return (a:number)=>{
   const c=Math.cos(a),s=Math.sin(a)
   verts.forEach((p,j)=>{
     const x=pivot.x+c*p.x-s*p.r,r=pivot.r+c*p.r+s*p.x
     points.setXYZ(j,x,r*p.c,r*p.s)
   })
   points.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere()
 }
}
function instances(geo:T.BufferGeometry,name:string,parent:T.Group,count:number,metalness=.68,roughness=.29){
 const mat=new T.MeshStandardMaterial({vertexColors:true,metalness,roughness,side:T.DoubleSide})
 mat.userData.keepColor=true
 const mesh=new T.InstancedMesh(geo,mat,count)
 mesh.name=name;mesh.frustumCulled=false;parent.add(mesh)
 return mesh
}


// The coloured regions share one physical pivot and a matching section
// at x=vaneEnd. Revolving the same profile in each sector prevents any
// clearance jump between the blue plate and the lobe during actuation.
export function installFoil(foil:T.Group,count:number,mid:number,throat:number,guide:(x:number,w:number)=>number){
 const U={x:upperX,r:mid}
 const section=(x:number,w:number):[number,number]=>{
    const y=guide(x,w)
    const u=Math.max(0,Math.min(1,(throat-x)/3))
    const skin=x<vaneEnd?blueGauge(x):(1.2-.81*(x-vaneEnd)/(throat-vaneEnd))*u*u*(3-2*u)
    return [y-skin,y+skin]
 }
 const blue=leaf(foil,count,'热侧矢量板 · 左端固定铰','#187fc1','#68c5f9',U,vaneEnd,section,'blue')
 const lobes=leaf(foil,count,'冷热隔板 · 24 瓣联动尾缘','#a8b2bb','#e4e9eb',U,throat,section,'lobe')
 return (angle:number)=>{blue(angle);lobes(angle)}
}

export function installLinkage(group:T.Group,foil:T.Group,duct:T.Group,mid:number,throat:number,
   inner:(x:number)=>number,guide:(x:number,w:number)=>number,roof:(x:number,w:number)=>number,half:boolean,sector:boolean){
 const count=sector?1:half?12:24
 const {L,U,len}=motion(mid,0)
 const bottom=leaf(duct,count,'长弧旁通板 · 前铰下翻','#3b8892','#b3e5dd',L,flapEnd(mid),
   x=>[inner(x)-Math.min(2,1.25+.28*(flapEnd(mid)-x)),inner(x)])
 const top=installFoil(foil,count,mid,throat,guide)
 const drive=installDrive(duct,count,inner,roof)
 const lower=instances(lever(false,inner,mid),'下板铰轴与双耳座',duct,count)
 const upper=instances(lever(true,inner,mid),'矢量板铰轴与双耳座',foil,count)
 const link=instances(tieRod(len),'定长联动杆与锁紧螺母',duct,count)
 const mat=new T.Matrix4(),rot=new T.Matrix4()
 function place(mesh:T.InstancedMesh,p:Point,a:number){
   mat.makeRotationZ(a).setPosition(p.x,p.r,0)
   for(let j=0;j<count;j++)mesh.setMatrixAt(j,rot.makeRotationX(-pitch*(j+.5)).multiply(mat))
   mesh.instanceMatrix.needsUpdate=true
 }
 let previous=-1
 function setOpening(v:number){
   if(v===previous)return
   const pose=motion(mid,v)
   const {a,b,lower:p,upper:q}=pose
   drive(pose)
   top(b);bottom(a);place(lower,L,a);place(upper,U,b)
   place(link,p,Math.atan2(p.x-q.x,q.r-p.r))
   previous=v
 }
 group.userData.link=link
 group.userData.setOpening=setOpening
 setOpening(0)
}


