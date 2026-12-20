import * as T from 'three'

type Section=[number,number]
type Turned=(path:Section[],half:boolean)=>T.BufferGeometry
const TAU=Math.PI*2
const shaftID=32, shaftOD=36, seat=45
const rimSteps=192
const contour=(r:number)=>Array.from({length:rimSteps},(_,i)=>{
  const a=i*TAU/rimSteps
  return new T.Vector2(r*Math.cos(a),r*Math.sin(a))
})

function surface(p:number[],n:number[],index:number[]){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(n,3))
  g.setIndex(index)
  return g
}

// The asset contains a closed fan hub, solid shaft ends and two small journals.
// Keep the original blades, ventilation slots, bolt recesses and outer shells.
// Re-cut the planar end faces from their boundary loops. Scaling the original
// bore vertices would invert triangles around the vents.
function machine(g:T.BufferGeometry,x0:number,x1:number,r:number){
  const p=g.getAttribute('position'),n=g.getAttribute('normal'),ix=g.getIndex()!
  const positions:number[]=[],normals:number[]=[],indices:number[]=[]
  const ends=[new Map<number,number>(),new Map<number,number>()]
  const remap=new Map<number,number>()
  const radius=(i:number)=>Math.hypot(p.getY(i),p.getZ(i))
  function preserve(i:number){
    let k=remap.get(i)
    if(k===undefined){
      k=positions.length/3
      remap.set(i,k)
      positions.push(p.getX(i),p.getY(i),p.getZ(i))
      normals.push(n.getX(i),n.getY(i),n.getZ(i))
    }
    indices.push(k)
  }
  for(let j=0;j<ix.count;j+=3){
    const a=ix.getX(j),b=ix.getX(j+1),c=ix.getX(j+2)
    const x=p.getX(a)
    const end=Math.abs(x-x0)<.0001?0:Math.abs(x-x1)<.0001?1:-1
    if(end!==-1&&x===p.getX(b)&&x===p.getX(c)){
      const edges=ends[end],base=p.count
      for(const [u,v] of [[a,b],[b,c],[c,a]]){
        if(!edges.delete(v*base+u))edges.set(u*base+v,v)
      }
    }else if(radius(a)>r&&radius(b)>r&&radius(c)>r){
      preserve(a);preserve(b);preserve(c)
    }
  }
  const circle=contour(r)
  for(const [side,x] of [x0,x1].entries()){
    const links=new Map<number,number>()
    for(const [key,v] of ends[side])links.set((key-v)/p.count,v)
    const loops:T.Vector2[][]=[]
    while(links.size){
      const start=links.keys().next().value!
      const ring:T.Vector2[]=[]
      let k=start
      do{
        ring.push(new T.Vector2(p.getY(k),p.getZ(k)))
        const next=links.get(k)
        if(next===undefined)throw Error('主轴端面边界未闭合')
        links.delete(k);k=next
      }while(k!==start)
      if(ring[0].length()>r)loops.push(ring)
    }
    const area=(a:T.Vector2[])=>Math.abs(T.ShapeUtils.area(a))
    loops.sort((a,b)=>area(b)-area(a))
    loops.push(circle)
    const faces=T.ShapeUtils.triangulateShape(loops[0],loops.slice(1)),base=positions.length/3
    for(const loop of loops)for(const point of loop){
      positions.push(x,point.x,point.y);normals.push(side?1:-1,0,0)
    }
    for(const [a,b,c] of faces)indices.push(base+a,base+(side?b:c),base+(side?c:b))
  }
  // The inside wall shares its polygon with both of the new bores.
  const base=positions.length/3
  for(const [j,q] of circle.entries()){
    for(const x of [x0,x1]){
      positions.push(x,q.x,q.y);normals.push(0,-q.x/r,-q.y/r)
    }
    const a=base+j*2,b=base+(j+1)%circle.length*2
    indices.push(a,a+1,b,b,a+1,b+1)
  }
  return surface(positions,normals,indices)
}

// Clip the actual blade and motor solids, keeping the far half. Match seam
// vertices between faces with split normals and cap every closed section.
function axialCut(g:T.BufferGeometry){
  const p=g.getAttribute('position'),n=g.getAttribute('normal'),ix=g.getIndex()!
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
  for(let j=0;j<ix.count;j+=3){
    const a=ix.getX(j),b=ix.getX(j+1),c=ix.getX(j+2)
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

/** A continuous Ø64 shaft passage emerges at x=438, outside diameter 72. */
export function hollowHub(fan:T.Group,motor:T.Group,turned:Turned):(half:boolean)=>void{
  const cuts:{node:T.Mesh,whole:T.BufferGeometry,section:T.BufferGeometry}[]=[]
  const cut=(node:T.Mesh,section:T.BufferGeometry)=>cuts.push({node,whole:node.geometry,section})
  const rework=(group:T.Group,id:string,x0:number,x1:number,r:number)=>{
    const node=group.children.find(node=>(node.userData.id||node.name)===id) as T.Mesh
    const source=node.geometry
    node.geometry=machine(source,x0,x1,r)
    source.dispose()
    cut(node,axialCut(node.geometry))
  }
  rework(fan,'fan',110,210,shaftOD)
  rework(motor,'main-motor',266.23,416.77,seat)
  rework(motor,'motor-front-cap',248.2,266.23,seat)
  rework(motor,'motor-rear-cap',416.77,434.8,seat)

  const metal=(color:string,finish:string)=>{
    const m=new T.MeshStandardMaterial({color,metalness:.76,roughness:.29,side:T.DoubleSide})
    m.userData.finish=finish
    return m
  }
  const silver=metal('#c5d4df','machined-aluminium')
  const alloy=metal('#8fa2b2','motor-rotor-steel')
  const blue=metal('#385670','casing-satin')
  const dark=metal('#253848','motor-laminated-steel')
  const copper=metal('#cf9e55','motor-copper-windings')
  const lathe=(g:T.Group,name:string,poly:Section[],m:T.MeshStandardMaterial)=>{
    const node=new T.Mesh(turned(poly,false),m)
    node.name=name;node.userData={id:name,finish:m.userData.finish}
    g.add(node);cut(node,turned(poly,true))
  }
  const ring=(name:string,x:number,y:number,inlet:number,outlet:number,material:T.MeshStandardMaterial)=>{
    lathe(motor,name,[[x,inlet],[x,outlet],[y,outlet],[y,inlet]],material)
  }
  // Rolled inlet nose and hollow spinner. Both flow surfaces are tangent
  // at the leading edge, and the inner profile leaves the lip axially.
  function arc(a:Section,b:Section,c:Section,d:Section){
    return Array.from({length:29},(_,i):Section=>{
      const t=i/28,u=1-t
      const f=(k:number)=>u*u*u*a[k]+3*t*u*u*b[k]+3*t*t*u*c[k]+t*t*t*d[k]
      return [f(0),f(1)]
    })
  }
  lathe(fan,'风扇中心进气整流锥',[
    ...arc([0,44],[0,64],[65,120.975],[110,120.975]),
    [110,113.5],...arc([103,113.5],[65,111],[9,59],[8,45]),
    ...arc([8,45],[8,39],[23,36],[36,36]).slice(1),
    ...arc([36,32],[18,32],[0,34],[0,44]).slice(0,-1)
  ],silver)
  lathe(fan,'风扇轮毂内衬',[[36,32],[36,36],[110,36],[110,32]],blue)
  lathe(fan,'风扇轮毂空心轴',[[110,32],[110,36],[210,36],[210,32]],alloy)
  ring('主电机空心轴',210,438,shaftID,shaftOD,blue)
  lathe(motor,'前联轴器',[[210,36],[210,55.5],[216,55.5],[218,54],[222,45],
    [228,42],[238,42],[239,41],[239,36]],alloy)
  ring('联轴器箍圈',230,235,42,43.4,silver)
  ring('前止动套',239,248.2,36,39.5,dark)
  ring('主电机转子',266.23,416.77,36,42.4,dark)
  ring('转子叠片',270,413,42.4,44.45,alloy)
  for(const [x,y] of [[248.2,266.23],[416.77,434.8]]){
    ring('空心轴承座',x,y,42.8,seat,alloy)
    ring('轴承内圈',x,y,36,39.25,silver)
    ring('轴承保持架',x+1,y-1,40.2,42.8,dark)
    ring('轴承滚道',x+2.8,y-2.8,39.25,40.2,dark)
    ring('轴承前肩',x+.6,x+2.8,39.25,40.2,copper)
    ring('轴承后肩',y-2.8,y-.6,39.25,40.2,copper)
  }
  return half=>{
    for(const {node,whole,section} of cuts)node.geometry=half?section:whole
  }
}

