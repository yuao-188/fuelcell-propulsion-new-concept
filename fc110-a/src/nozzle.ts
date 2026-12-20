import * as T from 'three'
import {tooling} from './assembly'
import {nozzleX,fairingX,end,exhaustR} from './design'
type Pt=[number,number]

// Socket screws are installed from the nozzle side into the exchanger flange.
// Every row starts half a pitch off the cut plane, so no hardware floats on
// the removed half of the assembly. The recess is part of each head profile.
function fasteners(root:T.Group,half:boolean,face:number,pcdR:number){
 const count=36
 function row(name:string,profile:Pt[],color:string,hex=false){
   const geo=new T.LatheGeometry(profile.map(([x,r])=>new T.Vector2(r,x)),24)
   if(hex){
     // Match the circular mouth exactly and form the six flats below it.
     const vertices=geo.getAttribute('position')
     for(let i=0;i<vertices.count;i++){
       if(i%profile.length===0)continue
       const a=(Math.floor(i/profile.length)%4-2)*Math.PI/12
       const factor=Math.cos(Math.PI/6)/Math.cos(a)
       vertices.setXYZ(i,vertices.getX(i)*factor,vertices.getY(i),vertices.getZ(i)*factor)
     }
     geo.computeVertexNormals()
   }
   geo.rotateZ(-Math.PI/2).translate(face,pcdR,0)
   const metal=new T.MeshStandardMaterial({color,metalness:.9,roughness:.27,side:T.DoubleSide})
   const mesh=new T.InstancedMesh(geo,metal,half?count/2:count)
   mesh.name=name;mesh.userData={id:name,finish:'machined-fastener'}
   const rot=new T.Matrix4()
   for(let i=0;i<mesh.count;i++)mesh.setMatrixAt(i,rot.makeRotationX(-2*Math.PI*(i+.5)/count))
   root.add(mesh)
 }
 row('喷口压紧垫圈',[[0,1.45],[0,2.85],[.46,2.85],[.65,2.68],[.65,1.45],[0,1.45]],'#4c6574')
 row('喷口紧固螺钉',[[0,0],[0,1.43],[.65,1.43],[.65,2.16],[.84,2.33],[3.28,2.33],
   [3.65,2.02],[3.65,1.37],[3.39,1.15]],'#c1d0d6')
 row('螺钉内六角',[[3.39,1.15],[3.33,1],[2.32,1],[2.32,0]],'#263c4b',true)
}

// Fixed annular contraction starts directly at the exchanger flange.
// The internal fairing leaves room for the separator and both drain unions.
export function createNozzle(half:boolean){
 const root=new T.Group(),{add,steel,deep,trim,core}=tooling(root,half)
 root.name='固定式短收敛喷口'
 const trace=(a:number,b:number,fn:(t:number)=>number,n=44):Pt[]=>Array.from({length:n+1},(_,i)=>[a+(b-a)*i/n,fn(i/n)])
 const x=nozzleX, lip=end-3
 const bore=(t:number)=>exhaustR-(exhaustR-182)*t*t*(2-t)
 const wrap=(t:number)=>bore(t)+6-2*t*t
 const land=exhaustR+3.45, rim=exhaustR+10.25
 // Turn a shallow tool clearance behind the flange without changing the
 // internal contraction, outlet diameter or largest existing fastener radius.
 const outside:Pt[]=[[x,land],[x+11,land],[x+14,land+.37],
   ...trace(x,lip,wrap).slice(7)]
 add('固定收敛壁',[...trace(x,lip,bore),...outside.reverse()],steel)
 add('喷口密封垫',[[x,land],[x,rim-.7],[x+.95,rim-.7],[x+.95,land]],deep)
 add('喷口安装法兰',[[x+.95,land],[x+.95,rim-.52],[x+1.47,rim],[x+4.9,rim],
   [x+5.2,rim-.3],[x+5.2,land]],trim)
 fasteners(root,half,x+5.2,exhaustR+7)
 add('排气口卷边',[[lip,182],[end-1.5,181.62],[end-.4,182.08],[end,183.12],[end-.4,184.3],[end-1.5,185.35],[lip,186]],trim)
 const skirt=trace(fairingX,end-4,t=>70-24*t*t*t,34)
 // Separate the flush centring shoulder from the fairing without adding
 // any projections into the annular exhaust stream.
 const ringEnd=skirt[3][0]
 add('中心整流体定位环',[...skirt.slice(0,3),[ringEnd-.6,skirt[3][1]],[ringEnd,69.5],
   [ringEnd,skirt[3][1]-2.4],...skirt.slice(0,3).reverse().map(([u,r]):Pt=>[u,r-2.4])],trim)
 skirt.splice(0,3)
 add('尾部中心整流体',[...skirt,[end-2,43.4],[end-.5,40.7],[end,38],[end,0],[end-2.4,0],[end-2.4,37.8],[end-2.9,40],[end-4,42.8],
 ...skirt.slice(0,-1).map(([u,r]):Pt=>[u,r-2.4]).reverse()],core)
 return root
}
