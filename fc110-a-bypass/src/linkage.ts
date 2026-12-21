import * as T from 'three'
import {installDrive} from './actuator'

// In each meridian the two pilot levers and tie rod form a four-bar.
// Angles are measured about the local tangent. Positions here are in mm.
type Point={x:number,r:number}
export const hingeX=3.6, lowerR=67.6, seam=38, upperX=2.1, vaneEnd=26, rearX=39, tipRadius=1.76
const pitch=Math.PI/12, travel=21*Math.PI/180
const armL={x:16,r:14},armU={x:18,r:-9.5}
function spin(p:Point,a:number,h:Point){
 const c=Math.cos(a),s=Math.sin(a)
 return {x:h.x+c*p.x-s*p.r,r:h.r+s*p.x+c*p.r}
}
export function motion(mid:number,opening:number){
 const L={x:hingeX,r:lowerR},U={x:upperX,r:mid}
 const len=Math.hypot(U.x+armU.x-L.x-armL.x,U.r+armU.r-L.r-armL.r)
 const a=-travel*Math.max(0,Math.min(100,opening))/100
 const lower=spin(armL,a,L),dx=lower.x-U.x,dy=lower.r-U.r
 const arm=Math.hypot(armU.x,armU.r),d=Math.hypot(dx,dy)
 // Choose the same circle-intersection branch throughout the stroke.
 const beta=Math.acos(Math.max(-1,Math.min(1,(arm*arm+d*d-len*len)/(2*d*arm))))
 const b=opening<=0?0:Math.atan2(dy,dx)+beta-Math.atan2(armU.r,armU.x)
 const upper=spin(armU,b,U)
 const tip=swing(vaneEnd,mid-4,U,b),rear={x:rearX,r:mid-11}
 // The servo drives an axial unison ring. Its links to the hot-side
 // rockers are pinned at both ends and always 21 mm between centres.
 const pickup=spin({x:26,r:12.2},a,L)
 const ring={x:pickup.x+Math.sqrt(21**2-(pickup.r-69.5)**2),r:69.5}
 return {L,U,a,b,lower,upper,len,tip,rear,pickup,ring}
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
function lever(top:boolean){
 const h=hardware(),p=top?armU:armL
 for(const s of [-1,1]){
   h.ear(top?[[12,-2.6],[16.5,-9.85],[19.4,-10.2],[21.25,-4.7],[17,-3.9]]:
     [[9,3.25],[13.9,14.7],[17.25,15],[20.5,12.17],[16,8.12]],s*2.23)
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
              pivot:Point,length:number,section:(x:number)=>[number,number]){
 const segments=28, n=16, pos:number[]=[],colors:number[]=[],idx:number[]=[]
 const doublePin=length===vaneEnd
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
   let low=pivot.x,high=pivot.x+1.99
   for(let i=0;i<16;i++){
     const x=(low+high)/2
     const [lo,hi]=section(x)
     if(Math.hypot(x-pivot.x,lo+(hi-lo)*w-pivot.r)<1.99)low=x
     else high=x
   }
   let end=length
   if(doublePin){
     let l=length-tipRadius,r=length
     for(let i=0;i<16;i++){
       const x=(l+r)/2,[lo,hi]=section(x)
       if(Math.hypot(x-length,lo+(hi-lo)*w-(pivot.r-4))<tipRadius)r=x
       else l=x
     }
     end=l
   }
   const x=high+(end-high)*u,[ri,ro]=section(x)
   return [x,ri+(ro-ri)*w,(v-.5)*pitch]
 }
 for(const k of [0,1]){
   surface(segments,n,(u,v)=>at(u,v,k),base,!k)
   surface(segments,1,(u,v)=>at(u,k,v),edge,!!k)
   surface(k&&!doublePin?1:16,n,(u,v)=>at(k,v,u),edge,!!k)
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


// A short telescopic lap takes up the changing distance to the fixed lobe.
// The male leaf and the two cheeks are independent rigid sections.
function lapJoint(foil:T.Group,count:number){
 const xyz:number[]=[],rgb:number[]=[],idx:number[]=[]
 const data:{u:number,v:number,c:number,s:number,mode:number}[]=[]
 type XY=[number,number]
 const n=16
 function panel(path:XY[],color:string,edge:string,mode:number){
   const pts=path.map(p=>new T.Vector2(...p)),tri=T.ShapeUtils.triangulateShape(pts,[])
   function point([u,v]:XY,j:number,paint:T.Color){
     const theta=pitch*(j/n-.5)
     xyz.push(0,0,0);rgb.push(paint.r,paint.g,paint.b)
     data.push({u,v,c:Math.cos(theta),s:Math.sin(theta),mode})
   }
   const base=new T.Color(color),cut=new T.Color(edge)
   for(let k=0;k<path.length;k++){
     for(let j=0;j<=n;j++){
       const p=data.length
       point(path[k],j,base);point(path[(k+1)%path.length],j,base)
       if(j)idx.push(p-2,p-1,p+1,p-2,p+1,p)
     }
   }
   for(const j of [0,n]){
     const p=data.length
     for(const v of path)point(v,j,cut)
     for(const [a,b,c] of tri)idx.push(p+a,p+(j?b:c),p+(j?c:b))
   }
 }
 const arc=(rad:number,h:number,sgn:number):XY[]=>Array.from({length:17},(_,k)=>{
   const y=h*(1-k/8)
   return [sgn*Math.sqrt(rad*rad-y*y),y]
 })
 panel(Array.from({length:40},(_,i)=>[tipRadius*Math.cos(i*Math.PI/20),tipRadius*Math.sin(i*Math.PI/20)] as XY),'#698494','#d4e5e8',0)
 panel([...arc(tipRadius,1.01,1),[3,-1.01],[3.4,-.5],[9.65,-.5],[9.65,.5],[3.4,.5],[3,1.01]],'#6eafd2','#b5e4fa',1)
 panel([...arc(1.99,1.13,-1),[-9.8,-1.13],[-9.8,-.53],[-3.2,-.53],[-3.2,.53],[-9.8,.53],[-9.8,1.13]],'#ab4b32','#eb8966',2)
 const geo=new T.BufferGeometry(),points=new T.Float32BufferAttribute(xyz,3)
 geo.setAttribute('position',points);geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));geo.setIndex(idx)
 const mesh=instances(geo,'矢量板右端活动铰与波瓣滑动搭接片',foil,count,.56,.29)
 for(let j=0;j<count;j++)mesh.setMatrixAt(j,new T.Matrix4().makeRotationX(-pitch*(j+.5)))
 return ({tip,rear}:ReturnType<typeof motion>)=>{
   const a=Math.atan2(rear.r-tip.r,rear.x-tip.x),c=Math.cos(a),s=Math.sin(a)
   data.forEach(({u,v,mode,c:cy,s:sy},i)=>{
     const origin=mode===2?rear:tip
     const x=origin.x+(mode?c*u-s*v:u),r=origin.r+(mode?s*u+c*v:v)
     points.setXYZ(i,x,r*cy,r*sy)
   })
   points.needsUpdate=true;geo.computeVertexNormals();geo.computeBoundingSphere()
 }
}

export function installLinkage(group:T.Group,foil:T.Group,duct:T.Group,mid:number,
   inner:(x:number)=>number,guide:(x:number)=>number,half:boolean,sector:boolean){
 const count=sector?1:half?12:24
 const {L,U,len}=motion(mid,0)
 const bottom=leaf(duct,count,'分段旁通板 · 后缘开启','#3b8892','#b3e5dd',L,seam,
   x=>[inner(x)-2*Math.min(1,(seam-x)/3),inner(x)])
 const top=leaf(foil,count,'热侧矢量板 · 波瓣前段','#187fc1','#68c5f9',U,vaneEnd,x=>{
   const y=guide(x),skin=1.65-.45*x/vaneEnd
   return [y-skin,y+skin]
 })
 const joint=lapJoint(foil,count)
 const drive=installDrive(duct,count,inner)
 const lower=instances(lever(false),'下板铰轴与双耳座',duct,count)
 const upper=instances(lever(true),'矢量板铰轴与双耳座',foil,count)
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
   joint(pose);drive(pose)
   top(b);bottom(a);place(lower,L,a);place(upper,U,b)
   place(link,p,Math.atan2(p.x-q.x,q.r-p.r))
   previous=v
 }
 group.userData.link=link
 group.userData.setOpening=setOpening
 setOpening(0)
}
