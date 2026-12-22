import * as T from 'three'
import type {motion} from './linkage'

type Pose=ReturnType<typeof motion>
type Section=[number,number][]
export const driver={pickup:{x:15,r:14},length:31,axis:54}
const tau=Math.PI*2,pitch=tau/24,R=driver.axis
const driveShift=42
type Roof=(x:number,w:number)=>number
const blue='#284760',dark='#142d3e',steel='#7494a7',nickel='#c9dbe4',brass='#e39b42',gold='#f8cd87'

// Vertex-coloured batches keep each rigid part to a single draw call.
function batch(){
 const pos:number[]=[],normal:number[]=[],rgb:number[]=[]
 function put(geo:T.BufferGeometry,color:string,x=0,y=0,z=0){
   geo.translate(x,y,z)
   const g=geo.index?geo.toNonIndexed():geo,c=new T.Color(color)
   const {position:p,normal:n}=g.attributes
   for(let i=0;i<p.count;i++){
     pos.push(p.getX(i),p.getY(i),p.getZ(i))
     normal.push(n.getX(i),n.getY(i),n.getZ(i));rgb.push(c.r,c.g,c.b)
   }
   g.dispose();geo.dispose()
 }
 const outline=(p:Section)=>new T.Shape(p.map(([x,y])=>new T.Vector2(x,y)))
 function plate(path:Section,z:number,width:number,color:string,holes:Section[]=[]){
   const shape=outline(path)
   for(const h of holes)shape.holes.push(outline(h))
   put(new T.ExtrudeGeometry(shape,{depth:width,bevelEnabled:false}),color,0,0,z-width/2)
 }
 function pin(x:number,y:number,z:number,r:number,width:number,c:string,n=18){
   put(new T.CylinderGeometry(r,r,width,n).rotateX(Math.PI/2),c,x,y,z)
 }
 function axis(a:number,b:number,r:number,c:string,y=0,z=0,n=24,q=r){
   put(new T.CylinderGeometry(q,r,b-a,n).rotateZ(-Math.PI/2),c,(a+b)*.5,y,z)
 }
 function sleeve(x0:number,x1:number,ri:number,ro:number,c:string,n=32,r1=ro){
   const path=[[ri,x0],[ro,x0],[r1,x1],[ri,x1],[ri,x0]].map(([r,x])=>new T.Vector2(r,x))
   put(new T.LatheGeometry(path,n).rotateZ(-Math.PI/2),c)
 }
 function finish(){
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
   g.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
   g.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
   return g
 }
 return {put,outline,plate,pin,axis,sleeve,finish}
}
const arc=(x:number,r:number,a:number,b:number,n=20):Section=>Array.from({length:n+1},(_,j)=>{
 const u=a+(b-a)*j/n;return [x+r*Math.cos(u),r*Math.sin(u)]
})
const bore=(x=0)=>arc(x,.91,0,tau,20).slice(0,-1)

// The two forks face one another, leaving the connecting rod free in
// the 2.4 mm gap between their cheeks. All pins run along the local tangent.
function clevis(inner?:(x:number)=>number){
 const h=batch()
 const path:Section=inner?[
   ...arc(0,1.97,Math.PI*1.07,Math.PI*1.91),
   ...Array.from({length:11},(_,i):[number,number]=>{
     const x=2.7-.462*i
     // Allow for the curved underside at both outside corners of the fork.
     return [x,inner(18.6+x)-2-81.6-.069]
   })
 ]:[...arc(0,1.97,Math.PI/2,1.5*Math.PI),[2.44,-1.22],[2.44,1.22]]
 h.pin(0,0,0,.86,4.46,nickel)
 for(const sign of [-1,1]){
   h.plate(path,1.71*sign,1.02,inner?steel:nickel,[bore()])
   h.pin(0,0,2.37*sign,1.5,.3,brass)
   h.pin(0,0,2.68*sign,1.03,.32,nickel,6)
   h.pin(0,0,2.85*sign,.52,.035,dark,6)
 }
 return h.finish()
}
function link(){
 const h=batch(),L=driver.length
 h.plate([...arc(0,1.82,Math.PI/2,Math.PI*1.5),[4,-1.14],[L-4,-1.14],
    ...arc(L,1.82,-Math.PI/2,Math.PI/2),[L-4,1.14],[4,1.14]],0,1.96,nickel,[bore(),bore(L)])
 for(const sign of [-1,1]){
   h.plate([[3.2,-.64],[L-3.2,-.64],[L-2.7,0],[L-3.2,.64],[3.2,.64],[2.7,0]],sign*1.02,.08,blue)
   h.plate([[5,-.28],[L-5,-.28],[L-4.6,0],[L-5,.28],[5,.28],[4.6,0]],sign*1.08,.04,steel)
 }
 return h.finish()
}
// Locate the load-carrying section just aft of the 24 pins. The forks seat
// against its forward face. Cut only the two exposed circumferential ends.
function annulus(count:number){
 const h=batch(),span=count*pitch
 const basis=new T.Matrix4().makeBasis(new T.Vector3(0,0,1),new T.Vector3(1,0,0),new T.Vector3(0,1,0))
 function band(path:Section,c:string){
   const contour=path.map(([x,y])=>new T.Vector2(R+y,x))
   h.put(new T.LatheGeometry([...contour,contour[0]],count*8,tau-span,span).applyMatrix4(basis),c)
   if(count<24){
     const edge=new T.ShapeGeometry(h.outline(path.map(([x,y])=>[x,y+R])))
     h.put(edge.clone(),nickel)
     h.put(edge.rotateX(-span),nickel)
   }
 }
 band([[2.44,-1.48],[2.85,-1.89],[5.34,-1.89],[5.78,-1.45],
   [5.78,1.45],[5.34,1.89],[2.85,1.89],[2.44,1.48]],steel)
 for(const s of [-1,1])band([[3.26,s*1.89],[3.37,s*2.04],[4.71,s*2.04],[4.82,s*1.89]],brass)
 return h.finish()
}
function piston(){
 const h=batch()
 h.axis(5.78,6.38,1.76,steel)
 h.axis(6.38,7.46,1.95,brass,0,0,6)
 h.axis(7.46,7.98,1.53,dark)
 h.axis(7.98,11.04,1.58,nickel)
 h.axis(11.04,11.9,1.38,steel)
 h.axis(11.9,33+driveShift,1.21,nickel)
 return h.finish()
}
function cylinder(roof:Roof){
 const h=batch()
 // Sliding ram, wiper, gland, screw housing, motor drum and rear cap.
 h.sleeve(63,63.6,1.27,2.1,nickel,32,2.65)
 h.sleeve(63.6,64.1,1.27,2.65,dark)
 h.sleeve(64.1,65.1,1.39,3.26,brass,8)
 h.sleeve(65.1,66.5,1.27,3.54,steel,32,4.35)
 h.sleeve(66.5,70.1,1.27,4.75,nickel)
 h.sleeve(70.1,78.95,1.27,4.05,blue)
 h.sleeve(78.95,79.7,1.27,4.68,nickel)
 h.sleeve(79.7,80.15,1.27,4.5,dark)
 h.sleeve(80.15,80.85,1.27,4.68,nickel)
 h.sleeve(80.85,81.58,1.27,4.33,brass)
 h.sleeve(81.58,89,1.27,4.28,blue)
 h.axis(89,91.1,4.28,blue)
 h.axis(91.1,91.55,4.36,dark)
 h.axis(91.55,92.6,4.63,steel)
 h.axis(92.6,94.1,4.26,nickel,0,0,32,3.68)
 h.axis(94.1,94.98,2.8,blue)
 h.axis(94.98,95.46,2.02,brass,0,0,8)
 for(let i=0;i<8;i++){
   const c=Math.cos(tau*(i+.5)/8),s=Math.sin(tau*(i+.5)/8)
   h.axis(81.58,91.1,.22,steel,4.31*c,4.31*s,10)
   h.axis(70.1,78.95,.25,steel,4.33*c,4.33*s,12)
   h.axis(94.1,94.58,.32,gold,3.23*c,3.23*s,6)
 }
 // The moved motor is mounted under the smooth aft guide. Cut the
 // upper shoe to the actual x-dependent seat instead of the old cylinder.
 const start=60.4,end=69.7,width=4.5
 const high=(x:number,z:number)=>{
   const r=roof(x+driveShift,0)
   const w=-Math.sin(24*Math.asin(z/r))
   return Math.sqrt(roof(x+driveShift,w)**2-z*z)-R
 }
 const low=(x:number)=>high(x,0)-1.8
 const corners:number[]=[]
 type Pt=[number,number,number]
 function quad(a:Pt,b:Pt,c:Pt,d:Pt){
   corners.push(...a,...b,...c,...a,...c,...d)
 }
 function shoe(i:number,j:number,top:boolean):Pt{
   const x=start+(end-start)*i/16,z=width*(j/6-1)
   return [x,top?high(x,z):low(x),z]
 }
 for(let i=0;i<16;i++){
   for(let j=0;j<12;j++){
     quad(shoe(i,j,true),shoe(i,j+1,true),shoe(i+1,j+1,true),shoe(i+1,j,true))
     quad(shoe(i,j,false),shoe(i+1,j,false),shoe(i+1,j+1,false),shoe(i,j+1,false))
   }
   for(const j of [0,12])
     quad(shoe(i,j,false),shoe(i,j,true),shoe(i+1,j,true),shoe(i+1,j,false))
 }
 for(const i of [0,16])for(let j=0;j<12;j++)
   quad(shoe(i,j,false),shoe(i,j+1,false),shoe(i,j+1,true),shoe(i,j,true))
 const pad=new T.BufferGeometry()
 pad.setAttribute('position',new T.Float32BufferAttribute(corners,3))
 pad.computeVertexNormals();h.put(pad,steel)
 const cradle:Section=[[-2.87,5.74],[2.87,5.74]]
 for(let j=0;j<=20;j++){
   const z=2.87*(1-j*.1)
   cradle.push([z,Math.sqrt(4.75**2-z*z)])
 }
 const seat=new T.ExtrudeGeometry(h.outline(cradle),{depth:3.6,bevelEnabled:false})
 h.put(seat.rotateY(Math.PI/2),steel,66.5)
 const leg:Section=Array.from({length:15},(_,i)=>{
   const x=start+(end-start)*(1+i)/16
   return [x,low(x)]
 })
 leg.push([69.88,5.74],[66.69,5.74])
 const slot:Section=[[63.45,low(63.45)-2.65],[67.72,low(67.72)-2.65],[68.44,10.36],[67.56,10.36]]
 h.plate(leg,0,2.45,nickel,[slot])
 for(const side of [-1,1]){
   for(const x of [62.02,68.08]){
     const y=low(x)
     const slope=(low(x+.1)-low(x-.1))/.2
     const tilt=Math.atan(slope)
     const stud=(r:number,t:number,d:number,n:number,c:string)=>
       h.put(new T.CylinderGeometry(r,r,t,n).rotateZ(tilt),c,x+Math.sin(tilt)*d,y-Math.cos(tilt)*d,side*2.94)
     stud(1.1,.27,.135,16,dark)
     stud(.85,.76,.65,6,gold)
   }
   h.pin(68.29,7.5,side*1.34,1,.23,steel)
   h.pin(68.29,7.5,side*1.6,.73,.29,brass,6)
 }
 return h.finish()
}

export function installDrive(parent:T.Group,count:number,inner:(x:number)=>number,roof:Roof){
 const material=new T.MeshStandardMaterial({vertexColors:true,metalness:.62,roughness:.29,side:T.DoubleSide})
 material.userData.keepColor=true
 function array(geo:T.BufferGeometry,title:string,step=1){
   const m=new T.InstancedMesh(geo,material,Math.ceil(count/step))
   m.frustumCulled=false;m.name=title;parent.add(m)
   const local=new T.Matrix4(),frame=new T.Matrix4()
   return (x:number,r:number,a=0)=>{
     local.makeRotationZ(a).setPosition(x,r,0)
     for(let i=0;i<m.count;i++)m.setMatrixAt(i,frame.makeRotationX(-pitch*(step*i+.5)).multiply(local))
     m.instanceMatrix.needsUpdate=true
   }
 }
 const pad=array(clevis(inner),'下板背部双耳与销轴')
 const fork=array(clevis(),'同步环前叉与销轴')
 const rocker=array(link(),'同步环短连杆 · 31 mm')
 const ram=array(piston(),'直线推杆与锁紧螺母',8)
 const fixed=array(cylinder(roof),'电动作动器与导流壁吊架',8)
 fixed(driveShift,R)
 const rail=new T.Mesh(annulus(count),material)
 rail.name='轴向滑移同步环';parent.add(rail)
 return ({pickup:p,ring:q,a}:Pose)=>{
   pad(p.x,p.r,a);fork(q.x,q.r)
   rocker(p.x,p.r,Math.atan2(q.r-p.r,q.x-p.x))
   rail.position.x=q.x;ram(q.x,q.r)
 }
}
