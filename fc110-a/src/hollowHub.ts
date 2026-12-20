import * as T from 'three'
import {millFinish} from './motor'

type Section=[number,number]
type Turned=(path:Section[],half:boolean)=>T.BufferGeometry
const TAU=Math.PI*2
function surface(p:number[],n:number[],index:number[]){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(n,3))
  g.setIndex(index)
  return g
}

// Clip the actual blade and motor solids, keeping the far half. Match seam
// vertices between faces with split normals and cap every closed section.
export function axialCut(g:T.BufferGeometry){
  const p=g.getAttribute('position'),n=g.getAttribute('normal'),ix=g.getIndex()
  const idx=(i:number)=>ix?ix.getX(i):i
  const positions:number[]=[],normals:number[]=[],indices:number[]=[]
  const remap=new Map<number,number>(),border=new Map<string,string>()
  const onPlane=new Map<string,T.Vector2>()
  const z=(i:number)=>Math.abs(p.getZ(i))<1e-5?0:p.getZ(i)
  const vertex=(i:number,j=i)=>{
    const key=i===j?i:p.count+Math.min(i,j)*p.count+Math.max(i,j)
    let k=remap.get(key)
    if(k!==undefined)return k
    k=positions.length/3
    remap.set(key,k)
    const t=i===j?0:z(i)/(z(i)-z(j))
    const f=(a:number,b:number)=>a+(b-a)*t
    positions.push(f(p.getX(i),p.getX(j)),f(p.getY(i),p.getY(j)),i===j?z(i):0)
    const v=new T.Vector3(f(n.getX(i),n.getX(j)),f(n.getY(i),n.getY(j)),f(n.getZ(i),n.getZ(j))).normalize()
    normals.push(v.x,v.y,v.z)
    return k
  }
  const key=(i:number)=>{
    const x=positions[3*i],y=positions[3*i+1],k=Math.round(x*10000)+','+Math.round(y*10000)
    onPlane.set(k,new T.Vector2(x,y))
    return k
  }
  for(let j=0;j<(ix?.count??p.count);j+=3){
    const a=idx(j),b=idx(j+1),c=idx(j+2)
    if(Math.min(z(a),z(b),z(c))>=0)continue
    if(Math.max(z(a),z(b),z(c))<0){indices.push(vertex(a),vertex(b),vertex(c));continue}
    const clip:number[]=[]
    for(const [u,v] of [[a,b],[b,c],[c,a]]){
      if(z(u)<=0)clip.push(vertex(u))
      if(z(u)*z(v)<0)clip.push(vertex(u,v))
    }
    for(let k=2;k<clip.length;k++)indices.push(clip[0],clip[k-1],clip[k])
    for(let k=0;k<clip.length;k++){
      const u=clip[k],v=clip[(k+1)%clip.length]
      if(positions[u*3+2]===0&&positions[v*3+2]===0){
        const from=key(u),to=key(v)
        if(from!==to)border.set(from,to)
      }
    }
  }
  while(border.size){
    const start=border.keys().next().value!
    let k=start
    const path:T.Vector2[]=[]
    do{
      const next=border.get(k)
      if(!next)throw Error('主轴剖面边界未闭合 '+k)
      path.push(onPlane.get(k)!)
      border.delete(k);k=next
    }while(k!==start)
    const base=positions.length/3
    const faces=T.ShapeUtils.triangulateShape(path,[])
    for(const q of path){positions.push(q.x,q.y,0);normals.push(0,0,1)}
    for(const [a,b,c] of faces)indices.push(base+a,base+b,base+c)
  }
  return surface(positions,normals,indices)
}

// A single axial pole closes the nose. The last ring shares the diameter
// and angular pitch of the original, unbored fan hub at x=110.
function spinner(){
  const count=96, rows=52, radius=120.975057
  const p=[0,0,0],n=[-1,0,0],ix:number[]=[]
  for(let k=1;k<=rows;k++){
    const t=k/rows,u=1-t
    const x=t*t*(3*u*64+110*t)
    const r=3*t*u*u*28+radius*t*t*(3*u+t)
    const dx=2*u*t*64+t*t*46,dr=u*u*28+2*u*t*(radius-28)
    const length=Math.hypot(dx,dr)
    for(let i=0;i<count;i++){
      const a=i*TAU/count,c=Math.cos(a),s=Math.sin(a)
      p.push(x,r*c,r*s)
      n.push(-dr/length,dx*c/length,dx*s/length)
      const b=1+(k-1)*count,j=b+i,l=b+(i+1)%count
      if(k===1)ix.push(0,l,j)
      else ix.push(j-count,l-count,j,j,l-count,l)
    }
  }
  const center=p.length/3
  p.push(110,0,0);n.push(1,0,0)
  for(let i=0;i<count;i++){
    const j=3*(center-count+i)
    p.push(110,p[j+1],p[j+2]);n.push(1,0,0)
    ix.push(center,center+1+i,center+1+(i+1)%count)
  }
  return surface(p,n,ix)
}

// Two separate skins with real through-windows. Each opening occupies
// 22.5 degrees of a 30 degree sector. The cut plane crosses opposite
// window centres, leaving an unobstructed view into the front plenum.
function intakeShoulder(){
  const rows=36, sectors=12, pitch=16, steps=sectors*pitch
  const i0=2,i1=pitch-2,k0=7,k1=rows-7
  const p:number[]=[],ix:number[]=[]
  const vertex=(wall:number,k:number,i:number)=>(wall*(rows+1)+k)*steps+i%steps
  for(let wall=0;wall<2;wall++){
    for(let k=0;k<=rows;k++)for(let i=0;i<steps;i++){
      const j=i%pitch
      const corner=(j===i0||j===i1)&&(k===k0||k===k1)
      // Ease the four corners of each port, retaining a regular seam
      // at both axial ends and a continuous rib between adjacent ports.
      const u=(k+(corner?(k===k0?.88:-.88):0))/rows,v=1-u
      const a=(i-pitch/2+(corner?(j===i0?.32:-.32):0))*TAU/steps
      const x=211*v**3+3*v*v*u*(218+wall*5)+3*v*u*u*(220+wall*3)+232*u**3
      const r=120.8+35.2*u*u*(3-2*u)-5*wall
      p.push(x,r*Math.cos(a),r*Math.sin(a))
    }
    for(let k=0;k<rows;k++)for(let i=0;i<steps;i++){
      const j=i%pitch
      if(k>=k0&&k<k1&&j>=i0&&j<i1)continue
      const a=vertex(wall,k,i),b=vertex(wall,k,i+1)
      const c=vertex(wall,k+1,i),d=vertex(wall,k+1,i+1)
      if(wall===0)ix.push(a,b,c,c,b,d)
      else ix.push(a,c,b,c,d,b)
    }
  }
  // Duplicate vertices around machined edges for a clean specular break.
  const bridge=(path:number[])=>{
    const base=p.length/3
    for(const i of path)for(const j of [i,i+(rows+1)*steps]){
      p.push(p[j*3],p[j*3+1],p[j*3+2])
    }
    for(let j=0;j<path.length;j++){
      const a=base+2*j,b=base+2*((j+1)%path.length)
      ix.push(a,a+1,b,b,a+1,b+1)
    }
  }
  const edge=(k:number)=>Array.from({length:steps},(_,i)=>vertex(0,k,i))
  bridge(edge(0));bridge(edge(rows).reverse())
  for(let s=0;s<sectors;s++){
    const path:number[]=[]
    const at=(k:number,i:number)=>path.push(vertex(0,k,s*pitch+i))
    for(let i=i1;i>i0;i--)at(k0,i)
    for(let k=k0;k<k1;k++)at(k,i0)
    for(let i=i0;i<i1;i++)at(k1,i)
    for(let k=k1;k>k0;k--)at(k,i1)
    bridge(path)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix)
  g.computeVertexNormals()
  return g
}

/** The fan is the original closed GLB. The motor layer receives only the
 * fixed, vented shoulder. Its aft register is x=232, R151..156. */
export function solidHub(fan:T.Group,motor:T.Group,turned:Turned):(half:boolean)=>void{
  const cuts:{node:T.Mesh,whole:T.BufferGeometry,section:T.BufferGeometry}[]=[]
  const cut=(node:T.Mesh,section=axialCut(node.geometry))=>{
    const hub=node.name==='风扇实心整流锥'
    if(hub||node.userData.id==='fan'||node.name==='fan'){
      const mat=node.material as T.MeshStandardMaterial
      if(!mat.map)millFinish(node.geometry,section,mat,hub?0:110,hub?110:210,hub?121:600)
    }
    cuts.push({node,whole:node.geometry,section})
  }
  const original=fan.children.find(node=>(node.userData.id||node.name)==='fan') as T.Mesh
  cut(original)
  const part=(g:T.Group,name:string,shape:T.BufferGeometry,color:string,finish:string,section?:T.BufferGeometry)=>{
    const mat=new T.MeshStandardMaterial({color,metalness:.76,roughness:.29,side:T.DoubleSide})
    mat.userData.finish=finish
    const node=new T.Mesh(shape,mat)
    node.name=name;node.userData={id:name,finish}
    g.add(node);cut(node,section)
  }
  part(fan,'风扇实心整流锥',spinner(),'#c5d4df','machined-aluminium')
  // The GLB hub bevel starts at x=198. Extend its rim, leaving 1 mm
  // running clearance ahead of the stationary shoulder.
  const rim:Section[]=[[198,120.975057],[209.5,120.975057],[210,120.8],[210,117],[198.731,117]]
  part(fan,'风扇后缘收口环',turned(rim,false),'#8fa2b2','machined-aluminium',turned(rim,true))
  part(motor,'固定机匣前整流肩 · 12 个进气窗',intakeShoulder(),'#385670','casing-satin')
  return half=>{
    for(const {node,whole,section} of cuts)node.geometry=half?section:whole
  }
}
