import * as THREE from 'three'
import {headers,sectors} from './headers'
import { stages } from './design'

// All lengths are in mm. X is the engine axis. At each axial station
// h is the radial distance from that station's inner edge of the plate.
const span=80, drop=12, width=120, land=5, pitch=1.25
const single=38, rows=84, holes=single+2*(rows-single)
const slope=drop/span, sec=Math.hypot(1,slope), channelLength=span*sec
// Constant square section normal to the bore. A section at fixed X is
// consequently taller than the actual square by the secant of the taper.
const rowEdge=(j:number)=>width/2+(j-rows/2)*pitch*sec
const edge=rowEdge(0), outer=rowEdge(rows)
const first=8, last=51, lo=rowEdge(first), hi=rowEdge(last)
const halfSpacing=pitch/2
const laneCentres=(j:number)=>j<single?[0]:[-halfSpacing,halfSpacing]
const silver='#bdcdd4', ink='#1d2a34', graphite='#3b4c57', lip='#849ca9'
const tau=Math.PI*2
type V=[number,number,number]
type Point=(x:number,h:number,z:number)=>V

function material(metalness:number,roughness:number,map:THREE.Texture|null=null){
  const m=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,metalness,roughness,vertexColors:true,map})
  m.userData.keepColor=true
  return m
}

class Surface {
  positions:number[]=[]
  colours:number[]=[]
  uvs:number[]=[]
  indices:number[]=[]
  tint=new THREE.Color()
  vertex([x,y,z]:V,c:string,u=0,v=0){
    this.positions.push(x,y,z)
    const rgb=this.tint.set(c)
    this.colours.push(rgb.r,rgb.g,rgb.b)
    this.uvs.push(u,v)
    return this.positions.length/3-1
  }
  quad(a:V,b:V,c:V,d:V,tint:string,end=tint){
    const n=this.vertex(a,tint)
    this.vertex(b,tint);this.vertex(c,end);this.vertex(d,end)
    this.indices.push(n,n+1,n+2,n,n+2,n+3)
  }
  geometry(){
    const g=new THREE.BufferGeometry()
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.positions,3))
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.colours,3))
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uvs,2))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    return g
  }
  add(parent:THREE.Group,name:string,m:THREE.Material){
    const mesh=new THREE.Mesh(this.geometry(),m)
    mesh.name=name;parent.add(mesh)
    return mesh
  }
}

// The inlet and outlet have different widths per pitch. Make two
// mip-filtered maps for the annulus. Close-ups use open geometry instead.
function mouths(r:number,delta:number){
  const w=64,h=rows*12, data=new Uint8Array(w*h*4)
  for(let j=0;j<h;j++){
    const v=(j+.5)*rows/h, t=2*(r+edge+v*pitch*sec)*Math.tan(delta/2)
    const y=Math.abs(v%1-.5)*pitch
    for(let k=0;k<w;k++){
      const z=Math.abs((k+.5)/w-.5)*t
      const d=Math.max(y,v<single?z:Math.abs(z-halfSpacing))
      const c=d<.43?0x0f1e28:d<.50?0x3c505b:d<.54?0x93a6af:
        t/2-z<.065?0x376860:t/2-z<.14?0x23313a:0x627681
      const p=4*(j*w+k)
      data[p]=c>>16;data[p+1]=c>>8;data[p+2]=c;data[p+3]=255
    }
  }
  const map=new THREE.DataTexture(data,w,h)
  map.colorSpace=THREE.SRGBColorSpace
  map.wrapS=THREE.RepeatWrapping;map.anisotropy=4
  map.generateMipmaps=true;map.minFilter=THREE.LinearMipmapLinearFilter
  map.magFilter=THREE.LinearFilter;map.needsUpdate=true
  return map
}

// The annular headers pass through the two unperforated margins. Build the
// opening, lining and compression seal here, leaving the centre genuinely open.
function margin(g:Surface,p:Point,bottom:number,top:number,outer:boolean,reverse?:Point){
  const a=land,b=span-land
  const v=(x:number,h:number)=>new THREE.Vector2(x,h)
  const outline=[v(a,bottom),v(b,bottom),v(b,top),v(a,top)]
  const cut:THREE.Vector2[][]=[]
  for(const c of headers.filter(c=>(c.h>60)===outer)){
    const at=(j:number,d:number)=>{const ang=tau*j/40,dx=d*Math.cos(ang);return v(c.x+dx,c.h+d*Math.sin(ang)+dx*slope)}
    const radius=c.r+.76
    cut.push(Array.from({length:40},(_,j)=>at(j,radius)))
    for(let j=0;j<40;j++){
      const q=(k:number,r:number,f=p,z=0)=>{const l=at(k,r);return f(l.x,l.y,z)}
      for(const [u,w,col] of [[c.r,c.r+.4,c.color],[c.r+.4,c.r+.61,silver],[c.r+.61,radius,ink]] as const)
        g.quad(q(j,u),q(j+1,u),q(j+1,w),q(j,w),col)
      if(reverse)g.quad(q(j,c.r),q(j+1,c.r),q(j+1,c.r,reverse),q(j,c.r,reverse),c.color,ink)
    }
  }
  const tris=THREE.ShapeUtils.triangulateShape(outline,cut)
  const pts=[...outline,...cut.flat()].map(u=>g.vertex(p(u.x,u.y,0),graphite))
  for(const tri of tris)g.indices.push(...tri.map(j=>pts[j]))
}

// Terraced section common to the exposed cell and the two half-ring cuts.
// The grooves lie on the reactant side, separate from the cooling bores.
function section(g:Surface,p:Point,reverse?:Point){
  const a=land,b=span-land
  const band=(u:number,v:number,h:number,k:number,c:string)=>
    g.quad(p(a,u,0),p(b,v,0),p(b,k,0),p(a,h,0),c)
  margin(g,p,0,6.8,false,reverse)
  band(lo-1,lo-1,lo,lo,lip)
  band(hi,hi,hi+1,hi+1,lip)
  band(hi+1,hi+1,hi+3,hi+6,'#172d36')
  band(hi+3,hi+6,hi+4,hi+7,'#377e7c')
  band(hi+4,hi+7,hi+15,hi+18,'#57aca3')
  band(hi+15,hi+18,hi+16,hi+19,'#8cc5b5')
  band(hi+16,hi+19,hi+18,hi+21,'#233442')
  margin(g,p,113.2,width,true,reverse)
  // The section exposes a strip of the membrane-side cathode field at
  // either end. The middle terrace opens the separate axial cooling bores.
  for(const top of [true,false]){
    const depth=-.155, port=headers[top?0:3], num=28, pitch=(b-a)/num
    const pt=(x:number,y:number,d=0)=>p(top?x:80-x,top?y:120-y,d)
    const start=(x:number)=>top?hi+18+3*(x-a)/(b-a):120-lo+1
    const tint=top?'#185f8e':'#267988',ink2=top?'#143e55':'#15545b'
    const end=(x:number)=>111.96-(x-a)*.034
    const root=(x:number)=>107.8-(x-a)*.015
    const strip=(u:number,v:number,l:number,t:number,z:number,shade:string,shade2=shade)=>
       g.quad(pt(u,l,z),pt(v,l,z),pt(v,t,z),pt(u,t,z),shade,shade2)
    // Open distribution slot, progressively tapering toward the sealed end.
    for(const [u,v] of [[a,8.6],[8.6,11.4],[11.4,b]]){
       g.quad(pt(u,root(u),depth),pt(v,root(v),depth),pt(v,end(v),depth),pt(u,end(u),depth),ink2,tint)
       if(u!==8.6){
         g.quad(pt(u,end(u),depth),pt(v,end(v),depth),pt(v,end(v),0),pt(u,end(u),0),silver)
         g.quad(pt(u,end(u)),pt(v,end(v)),pt(v,113.2),pt(u,113.2),graphite)
       }else{
         g.quad(pt(u,end(u),depth),pt(v,end(v),depth),pt(v,113.2,.015),pt(u,113.2,.015),tint,port.color)
         strip(u,v,113.2,114.76,.025,port.color)
       }
    }
    for(let j=0;j<num;j++){
      const x=a+j*pitch,xx=x+pitch,u=x+.62,v=xx-.62
      for(const [s,t] of [[x,u],[v,xx]]){
        g.quad(pt(s,start(s)),pt(t,start(t)),pt(t,root(t)),pt(s,root(s)),graphite)
        g.quad(pt(s,root(s)),pt(t,root(t)),pt(t,root(t),depth),pt(s,root(s),depth),lip)
      }
      for(const l of [u,v])g.quad(pt(l,start(l)),pt(l,start(l),depth),pt(l,root(l),depth),pt(l,root(l)),l===u?lip:silver)
      g.quad(pt(u,start(u),depth),pt(v,start(v),depth),pt(v,root(v),depth),pt(u,root(u),depth),'#142730',ink2)
      g.quad(pt(u,start(u)),pt(v,start(v)),pt(v,start(v),depth),pt(u,start(u),depth),ink)
    }
  }
}

export function createStack(index:number,half:boolean){
  const {ri,ro,n,name}=stages[index],delta=tau/n
  const root=new THREE.Group()
  root.name=name+' · 整体锥环电堆'
  root.userData={packCount:1,cellsPerPack:n,channelCountPerCell:holes,
    channelLength,clearAreaMm2:n*holes,innerSingleRows:single,outerDoubleRows:rows-single}
  const count=half?n/2:n
  const shell=new Surface(),rim=new Surface(),cut=new Surface()
  const pattern=sectors(ri,n)
  const angle=(j:number)=>{
    const k=Math.min(Math.floor(j),n-1)
    const [a,b]=pattern.cells[k]
    return -a-(b-a)*(j-k)
  }
  const at=(x:number,r:number,t:number):V=>[x,(r-x*slope)*Math.cos(t),(r-x*slope)*Math.sin(t)]
  const point=(x:number,r:number,j:number):V=>at(x,r,angle(j))
  // Revolve each shoulder with hard edges and smooth the circular sweep.
  function ring(g:Surface,x:number,r:number,xx:number,rr:number,c:string){
    for(let k=0;k<count;k++){
      const [a,b]=pattern.cells[k]
      const t=g.vertex(at(x,r,-a),c,0,0)
      g.vertex(at(xx,rr,-a),c,0,1)
      g.vertex(at(x,r,-b),c,1,0)
      g.vertex(at(xx,rr,-b),c,1,1)
      g.indices.push(t,t+2,t+3,t,t+3,t+1)
    }
  }
  // These two sealed inserts occupy separate angular sectors between cells.
  // Their radial bores deliver hydrogen and air to the outside galleries.
  for(const [a,b] of pattern.lands){
    for(const r of [ri,ro]){
      rim.quad(at(0,r,-a),at(80,r,-a),at(80,r,-b),at(0,r,-b),'#607884')
      for(const t of [a,b])rim.quad(at(0,r,-t),at(80,r,-t),at(80,r+(r===ri?1:-1),-t),at(0,r+(r===ri?1:-1),-t),graphite)
    }
    for(const x of [0,span])rim.quad(at(x,ri,-a),at(x,ro,-a),at(x,ro,-b),at(x,ri,-b),lip)
  }
  for(const x of [0,span]){
    const face=new Surface()
    ring(face,x,ri+edge,x,ri+outer,'#ffffff')
    face.add(root,x?'出气端 · 冷却孔':'进气端 · 冷却孔',material(.29,.45,mouths(ri-x*slope,delta)))
  }
  // Real small rebates separate adjacent graphite plates, including at the inner bore.
  const layers:[number,number,string][]=[
    [0,.36,'#16232c'],[.065,.36,'#55676e'],[.115,.08,'#869397'],
    [.145,.04,'#193340'],[.225,.04,'#2f424d'],[.84,.04,'#4e626c'],
    [.915,.13,'#1e303a'],[.955,.36,'#132028'],[1,.36,'']
  ]
  for(const [r,d] of [[ri,1],[ro,-1]]){
    for(let k=0;k<count;k++){
      for(let j=0;j<layers.length-1;j++){
        const [u,t,c]=layers[j],[v,f]=layers[j+1]
        const a=r+d*t,b=r+d*f
        const av=v===1?-pattern.cells[k][1]:angle(k+v)
        shell.quad(point(land,a,k+u),at(land,b,av),
          at(span-land,b,av),point(span-land,a,k+u),c)
      }
    }
    // Both compression shoulders fit inside the actual cone and the unperforated lands.
    for(const back of [false,true]){
      const X=(x:number)=>back?span-x:x
      const path:[number,number,string][]=[
        [0,edge,graphite],[0,4.2,'#718996'],[0,3.8,'#193240'],[0,3.3,silver],
        [0,1.1,'#d5e1e5'],[.94,0,'#9cabb1'],[3.45,0,'#435866'],
        [3.78,.30,'#182c38'],[4.15,.30,'#d4dfe3'],[4.49,0,'#9eacb3'],
        [land,0,'#506270'],[land,.37,'']
      ]
      for(let j=1;j<path.length;j++){
        const [u,t,c]=path[j-1],[v,f]=path[j]
        ring(rim,X(u),r+d*t,X(v),r+d*f,c)
      }
    }
  }
  if(half)for(const sign of [-1,1]){
    const p:Point=(x,h,z)=>[x,sign*(ri+h-x*slope),z]
    section(cut,p)
    for(const back of [false,true]){
      const x=back?span:0,b=back?span-land:land
      const heights=[0,1.1,3.3,4.2,edge,outer,width-4.2,width-3.3,width-1.1,width]
      const shades=[lip,silver,ink,graphite,'#50626d',graphite,ink,silver,lip]
      for(let k=0;k<heights.length-1;k++){
        const h=heights[k],t=heights[k+1]
        const w=(y:number)=>y===0||y===width?(back?span-.94:.94):x
        cut.quad(p(w(h),h,0),p(b,h,0),p(b,t,0),p(w(t),t,0),shades[k])
      }
    }
    // The longitudinal cut opens the nearest bore in each row.
    const a=land,b=span-land
    for(let j=first;j<last;j++){
      const h=rowEdge(j),t=rowEdge(j+1),l=h+.125*sec,u=t-.125*sec
      cut.quad(p(a,h,0),p(b,h,0),p(b,l,0),p(a,l,0),lip)
      cut.quad(p(a,u,0),p(b,u,0),p(b,t,0),p(a,t,0),lip)
      cut.quad(p(a,l,0),p(a,l,-1),p(b,l,-1),p(b,l,0),graphite)
      cut.quad(p(a,u,0),p(b,u,0),p(b,u,-1),p(a,u,-1),lip)
      cut.quad(p(a,l,-1),p(b,l,-1),p(b,u,-1),p(a,u,-1),ink)
      for(const x of [a,b])cut.quad(p(x,l,-1),p(x,u,-1),p(x,u,0),p(x,l,0),graphite)
    }
  }
  rim.add(root,'前后银色压边与内缘密封',material(.69,.29))
  shell.add(root,'周向石墨叠片',material(.32,.39))
  if(half)cut.add(root,'半剖 · 冷却流道与膜电极',material(.25,.44))
  return root
}

// Local coordinates use the leading inner edge of the centre plate as origin.
// At either end a wedge meets its neighbour exactly along their common bisector.
export function createDetail(index:number,expose=false){
  const {ri,n}=stages[index],delta=tau/n
  const root=new THREE.Group(),adjacent=new THREE.Group()
  root.name='双极板 · 130 个斜向方孔'
  root.userData={channelLength,channelCountPerCell:holes,innerSingleRows:single,
    outerDoubleRows:rows-single,pitch,channelArea:1}
  adjacent.name='邻片';adjacent.visible=!expose;root.add(adjacent)
  const body=new Surface(), bores=new Surface(), skin=new Surface()
  const p:Point=(x,h,z)=>[x,h-slope*x,z]
  const zHalf=(x:number,h:number)=>(ri+h-slope*x)*Math.tan(delta/2)
  const skinP:Point=(x,h,d)=>p(x,h,zHalf(x,h)+d)
  const trans=rowEdge(single)
  const a=land,b=span-land
  // End faces have one bore per row on the inside; the outer rows leave
  // a 0.25 mm bridge between a pair of bores. The membrane is on the solid side.
  for(const x of [0,span]){
    for(const [h,t,sz] of [[0,trans,.5],[trans,width,.5+halfSpacing]]){
      for(const sign of [-1,1]){
        const stops=[(y:number)=>sz,(y:number)=>sz+.036,
          ...[.20,.14,.065,0].map(d=>(y:number)=>zHalf(x,y)-d)]
        const colors=[lip,graphite,ink,sign===1?'#51b1a9':'#7f979e','#172e38']
        for(let j=0;j<colors.length;j++){
          const f=stops[j],g=stops[j+1]
          body.quad(p(x,h,sign*f(h)),p(x,t,sign*f(t)),p(x,t,sign*g(t)),p(x,h,sign*g(h)),colors[j])
        }
      }
    }
    const endStrip=(h:number,t:number,u:number,v:number,c:string)=>
      body.quad(p(x,h,u),p(x,t,u),p(x,t,v),p(x,h,v),c)
    endStrip(0,edge,-.5,.5,graphite)
    endStrip(outer,width,-1.125,1.125,graphite)
    endStrip(trans,outer,-.125,.125,'#8ba1aa')
    for(let j=0;j<rows;j++){
      const h=rowEdge(j),t=rowEdge(j+1)
      for(const z of laneCentres(j)){
        endStrip(h,h+.125*sec,z-.5,z+.5,'#7e909a')
        endStrip(t-.125*sec,t,z-.5,z+.5,'#7e909a')
      }
    }
  }
  for(const h of [0,width]){
    const u=zHalf(0,h),v=zHalf(span,h)
    body.quad(p(0,h,-u),p(0,h,u),p(span,h,v),p(span,h,-v),lip)
  }
  // The oblique tunnel's vertical step at constant x is sec mm. Projected
  // onto its true normal this is 1 mm, matching its circumferential width.
  const xs=[0,.16,1.75,a,b,span-1.75,span-.16,span]
  const colours=['#7b939e','#516a78','#30444f','#132631','#132631','#30444f','#516a78','#7b939e']
  for(let j=0;j<rows;j++){
    const h=rowEdge(j)+.125*sec,t=h+sec
    for(const z of laneCentres(j)){
      const rect=[[h,z-.5],[t,z-.5],[t,z+.5],[h,z+.5]]
      for(let k=0;k<xs.length-1;k++){
        const x=xs[k],xx=xs[k+1]
        const peeled=expose&&j>=first&&j<last&&z>=0&&x===a
        for(let q=0;q<4;q++){
          if(peeled&&q===2)continue
          const [u,f]=rect[q],[v,g]=rect[(q+1)%4]
          bores.quad(p(x,u,f),p(x,v,g),p(xx,v,g),p(xx,u,f),
            peeled&&q===3?lip:colours[k],peeled&&q===3?lip:colours[k+1])
        }
      }
    }
  }
  if(expose){
    section(skin,skinP,(x,h)=>p(x,h,-zHalf(x,h)))
    // Leave the negative-Z outer passage closed in the double-hole rows.
    for(const [h,t,z] of [[lo,trans,.5],[trans,hi,1.125]]){
      for(const x of [a,b])body.quad(p(x,h,z),p(x,t,z),skinP(x,t,0),skinP(x,h,0),graphite)
    }
    for(const [h,z] of [[lo,.5],[hi,1.125]])
      body.quad(p(a,h,z),p(b,h,z),skinP(b,h,0),skinP(a,h,0),silver)
    body.quad(p(a,trans,.5),p(b,trans,.5),p(b,trans,1.125),p(a,trans,1.125),silver)
    for(let j=first;j<last;j++){
      const h=rowEdge(j),t=rowEdge(j+1),z=j<single?.5:1.125
      for(const [u,v] of [[h,h+.125*sec],[t-.125*sec,t]])
        body.quad(p(a,u,z),p(b,u,z),p(b,v,z),p(a,v,z),silver)
    }
  }
  for(const sign of [-1,1]){
    const xs=[0,.4,1.15,4.7,a,b,span-4.7,span-1.15,span-.4,span]
    const cs=[silver,ink,graphite,'#927957','#3c505d','#927957',graphite,ink,silver]
    for(let k=0;k<xs.length-1;k++){
      const x=xs[k],xx=xs[k+1]
      if(expose&&sign===1&&x===a)continue
      const v=(u:number,h:number)=>p(u,h,sign*zHalf(u,h))
      if(expose&&sign===-1&&x===a){
        const back:Point=(u,h)=>v(u,h)
        margin(skin,back,0,lo-1,false)
        margin(skin,back,113.2,width,true)
        skin.quad(v(x,lo-1),v(xx,lo-1),v(xx,113.2),v(x,113.2),cs[k])
      }else skin.quad(v(x,0),v(xx,0),v(xx,width),v(x,width),cs[k])
    }
  }
  const wall=bores.add(root,'130 个方孔的通道内壁',material(.16,.59))
  const plate=body.add(root,'孔间肋和进出口端面',material(.32,.4))
  const face=skin.add(root,expose?'膜电极与反应气沟槽':'单片表面',material(.31,.44))
  if(expose)return root
  const rotate=(i:number)=>{
    const m=new THREE.Matrix4().makeRotationX(i*delta)
    return m.setPosition(0,ri*(Math.cos(i*delta)-1),ri*Math.sin(i*delta))
  }
  for(const source of [wall,plate]){
    const copies=new THREE.InstancedMesh(source.geometry,source.material,8)
    copies.name='邻片 · '+source.name
    let k=0
    for(let j=-4;j<=4;j++)if(j!==0)copies.setMatrixAt(k++,rotate(j))
    copies.instanceMatrix.needsUpdate=true;adjacent.add(copies)
  }
  // The outer contact surfaces on the two exposed edge cells close the sector.
  for(const sign of [-1,1]){
    const geo=face.geometry.clone(),size=geo.index!.count/2
    geo.setDrawRange(sign<0?0:size,size)
    const cap=new THREE.Mesh(geo,face.material)
    cap.name='边片外壁';cap.applyMatrix4(rotate(sign*4));adjacent.add(cap)
  }
  return root
}
