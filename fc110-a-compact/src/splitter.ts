import * as T from 'three'
import {splitter,stages} from './design'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

type P=[number,number]
const PI=Math.PI,TAU=2*PI, {gap,noseR,skinR,turnDepth,seat,barrelR}=splitter
const arc=(n:number,f:(t:number)=>P)=>Array.from({length:n+1},(_,j)=>f(j/n))
const smooth=(t:number)=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)}
const ringName='一级滑动分流环'
export function positionSplitter(root:T.Object3D,mm:number){
  const ring=root.getObjectByName(ringName)
  if(ring)ring.position.x=Math.max(0,Math.min(mm,splitter.travel))
}
const brushed='#aabac5',pearl='#d3e0e4',liner='#4c7285',dark='#263d4a',amber='#d09a59'
// The rear side of the bend is a dry annular bay. Three axial actuators
// travel in that bay, clear of the hot return and the fixed mixer foil.
export function createSplitter(half:boolean,sector=false,standalone=false){
 const root=new T.Group(),slider=new T.Group()
 root.name='一级集气腔和轴向分流器';slider.name=ringName;root.add(slider)
 const mat=(c:string,cut=false)=>{
   const m=new T.MeshStandardMaterial({color:c,metalness:cut?.36:.66,roughness:cut?.34:.285,side:T.DoubleSide})
   m.userData.keepColor=true
   return m
 }
 const span=sector?PI/144:half?PI:TAU
 const basis=new T.Matrix4().makeBasis(new T.Vector3(0,0,1),new T.Vector3(1,0,0),new T.Vector3(0,1,0))
 function surface(parent:T.Group,name:string,path:P[],color:string,cut=pearl){
   const section=path.map(([x,r])=>new T.Vector2(r,x))
   const shape=new T.LatheGeometry([...section,section[0]],sector?4:half?216:432,TAU-span,span)
   shape.applyMatrix4(basis)
   const m=new T.Mesh(shape,mat(color));m.name=name;parent.add(m)
   if(half||sector){
     const edge=new T.ShapeGeometry(new T.Shape(path.map(([x,r])=>new T.Vector2(x,r))))
     const slice=new T.Mesh(edge,mat(cut,true))
     slice.name=name+'剖口';parent.add(slice)
     const other=slice.clone();other.rotation.x=-span;parent.add(other)
   }
 }
 // Nose and telescoping shell are one rigid part. The 10 mm stroke
 // increases face clearance from 10 to 20 mm. No rotating or scaling.
 const rad=skinR-noseR
 const nose=arc(30,t=>[gap+rad*(1-Math.sin(t*PI)),noseR+rad*Math.cos(t*PI)])
 surface(slider,'分流环 · 圆鼻与滑套',[...nose,[15,134.6],[34.5,134.6],[38.7,134.6],
   [39.5,135.1],[39.5,135.65],[39.05,136.1],[32.5,136.1],[31.8,136.84],
   [15.4,136.84],[14.65,137.5],[14.3,138.75],[13.8,139]],'#bc7d40','#ffd18c')
 surface(slider,'分流环前缘亮边',[[15.8,136.84],[15.8,136.96],[16.95,136.96],[16.95,136.84]],pearl)
 surface(root,'滑套外导向座',[[25,137.16],[25.5,137],[seat,137],[seat,139],[26,139],[25,138.5]],liner,'#96bacb')
 for(const x of [27.4,29.8]){
   surface(root,'导向座耐磨带',[[x,136.88],[x+1.3,136.88],[x+1.3,137],[x,137]],dark)
 }
 surface(root,'座圈止口',[[33,139],[33.35,139.35],[34.9,139.35],[35.2,139]],brushed)
 // Continuous 35 mm return turn. Both curves end on the Ø133 barrel.
 const pivot=100,wall=2.2
 const turn=(w:number):P[]=>{
   const top=arc(40,t=>[24+(turnDepth-24+w)*Math.sin(t*PI/2),pivot+(32.15+w)*Math.cos(t*PI/2)])
   const bottom=arc(38,t=>[14+(turnDepth-14+w)*Math.cos(t*PI/2),pivot-(pivot-barrelR)*Math.sin(t*PI/2)])
   // Terminate the outer arc at the centre body with a finite axial foot.
   for(const p of bottom)p[0]+=w*((turnDepth+w-p[0])/(turnDepth+w-14))
   return [...top,...bottom.slice(1)]
 }
 const back=turn(wall)
 surface(root,'一级环形集气腔 · 回弯壁',[...turn(0),...back.slice().reverse(),[23,134.35],[22.6,133.95],[22.6,133.1],[23.2,132.4]],liner,'#9bbac7')
 const d=stages[1],land=d.mixed+d.diffuser
 const backX=(r:number)=>{
   const k=back.findIndex(([_,y])=>y<r)
   const p=back[k-1],q=back[k]
   return p[0]+(q[0]-p[0])*(p[1]-r)/(p[1]-q[1])
 }
 const topR=stages[0].ri
 const transition=(depth:number)=>{
   const start=backX(topR-depth)
   return arc(76,t=>{const x=start+((standalone?87:land)-start)*t;return [x,topR-depth+(d.frontRi-topR)*smooth((x-start)/((land-start)*.86))]})
 }
 {
   const heel=back.filter(p=>p[1]>topR-1.6&&p[1]<topR).reverse()
   surface(root,'回弯后座与二级过渡壁',[...transition(0),...transition(1.6).reverse(),...heel],'#637c90')
 }
 if(standalone)surface(root,'环形滑轨后衬',[[36,137],[49,137],[49,139],[36,139]],liner,'#9bbac7')
 if(sector)return root
 const mountR=(x:number)=>topR+(d.frontRi-topR)*smooth((x-backX(topR))/((land-backX(topR))*.86))
 // The actuator shoes sit on the dry side of the downstream transition.
 // Piston rods telescope in bored cylinders. Each pair of lugs is pinned
 // to the sleeve and translates with its rod.
 const actuatorR=111.5
 const palette=new Map<string,T.Material>()
 function drives(moving:boolean){
   const parts=new Map<string,T.BufferGeometry[]>()
   const collect=(g:T.BufferGeometry,c:string)=>{
     const group=parts.get(c)||[]
     group.push(g.index?g.toNonIndexed():g);parts.set(c,group)
   }
   const cyl=(x:number,stop:number,r:number,c:string,n=24)=>{
     collect(new T.CylinderGeometry(r,r,stop-x,n).rotateZ(-PI/2).translate((stop+x)/2,actuatorR,0),c)
   }
   const box=(x0:number,x1:number,y0:number,y1:number,z:number,width:number,c:string)=>
     collect(new T.BoxGeometry(x1-x0,y1-y0,width).translate((x0+x1)/2,(y0+y1)/2,z),c)
   const pin=(x:number,y:number,z:number,r:number,h:number,c:string,n=16)=>
     collect(new T.CylinderGeometry(r,r,h,n).rotateX(PI/2).translate(x,y,z),c)
   const prism=(points:P[],w:number,col:string)=>{
     const profile=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))
     collect(new T.ExtrudeGeometry(profile,{depth:w,bevelEnabled:false}).translate(0,0,-w/2),col)
   }
   if(moving){
     prism([[37.6,134.61],[37.6,112],[38.45,109.8],[40.35,109.8],[41.55,112],
             [39.1,122],[38.65,134.61]],4.4,brushed)
     box(37.6,39.2,130.2,134.63,0,7.2,amber)
     cyl(42.7,69,1.45,pearl)
     cyl(42.45,44.7,2.1,dark,8)
     for(const side of [-1,1]){
       box(37.48,43.5,109.7,113.3,side*2.83,1.2,liner)
       pin(39.5,actuatorR,side*3.71,1.48,.58,amber,8)
     }
     box(41.88,43.5,109.7,113.3,0,4.45,liner)
     pin(39.5,actuatorR,0,.94,7.1,pearl)
   }else{
     // Annuli are coaxial with the rod. No plunge into a solid motor body.
     const tube=(x:number,stop:number,r:number,c:string)=>{
       const path=[new T.Vector2(1.52,x),new T.Vector2(r,x),new T.Vector2(r,stop),new T.Vector2(1.52,stop),new T.Vector2(1.52,x)]
       collect(new T.LatheGeometry(path,28).applyMatrix4(basis).translate(0,actuatorR,0),c)
     }
     tube(55.2,57.4,2.76,dark);tube(57.4,59,3.82,pearl)
     tube(59,60,4.52,amber);tube(60,79.5,4.52,liner)
     tube(62.1,63.4,4.87,brushed);tube(74,75.3,4.87,brushed)
     cyl(79.5,81,4.66,pearl);cyl(81,82,3.8,dark,12)
     cyl(82,83.8,2.19,amber,8)
     for(const x of [62.75,74.65]){
       prism([[x-3.65,mountR(x-3.65)-.06],[x+3.65,mountR(x+3.65)-.06],
          [x+3.65,mountR(x+3.65)+1.2],[x+1.34,actuatorR-6],[x+1.34,actuatorR-4.51],
          [x-1.34,actuatorR-4.51],[x-1.34,actuatorR-6],[x-3.65,mountR(x-3.65)+1.2]],6.7,brushed)
       for(const sign of [-1,1]){
         const u=x+sign*2.68
         collect(new T.CylinderGeometry(.87,.87,1,6).translate(u,mountR(u)+1.72,0),dark)
       }
     }
   }
   const group=new T.Group()
   for(const [color,meshes] of parts){
     const g=mergeGeometries(meshes)
     if(!palette.has(color))palette.set(color,mat(color))
     group.add(new T.Mesh(g,palette.get(color)))
   }
   for(let j=0;j<(half?2:3);j++){
     const unit=group.clone(); unit.rotation.x=-(5+120*j)*PI/180
     unit.name=(moving?'滑套连杆':'轴向执行器')+' '+(j+1)
     ;(moving?slider:root).add(unit)
   }
 }
 drives(true);drives(false)
 return root
}
