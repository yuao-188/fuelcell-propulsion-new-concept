import * as T from 'three'
import {headers} from './headers'
import {stages} from './design'

// Same view direction for both gas faces. Reflect the distribution pattern in
// the plate coordinates (x,h), then apply the axial taper and the cell wedge.
export function createFields(i:number,anode:boolean):T.Group{
  const {name,n,ri}=stages[i],tan=Math.tan(Math.PI/n)
  const inlet=anode?2:0,outlet=anode?1:3
  const feed=headers[inlet],drain=headers[outlet]
  const X=(x:number)=>anode?80-x:x
  const group=new T.Group(),pole=anode?'阳极':'阴极'
  group.name=name+' · '+pole+'膜侧流场'
  const metal=(color:string,metalness=.49,roughness=.34)=>{
    const m=new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide})
    m.userData.keepColor=true
    return m
  }
  const carbon=metal('#344854'),inlay=metal('#9eb2b7',.68,.29)
  const rim=metal('#718892',.67,.31),rubber=metal('#13242b',.15,.62)
  const rib=metal('#849ba4',.68,.29),bead=metal('#c7d6d9',.64,.32)
  const seal=metal(anode?'#64b990':'#77bbc7',.36,.34)
  // Unwrap the pristine XY profile before mapping depths so the bore walls
  // stay circular in the viewing plane and normal to the through-axis.
  function add(label:string,s:T.Shape|T.Shape[],low:number|null,high:number,m:T.Material){
    const geo=low===high?new T.ShapeGeometry(s,18):
      new T.ExtrudeGeometry(s,{depth:1,bevelEnabled:false,curveSegments:18})
    const p=geo.getAttribute('position'),uv=geo.getAttribute('uv')
    for(let k=0;k<p.count;k++){
      const x=p.getX(k),h=p.getY(k),y=h-.15*x,r=(ri+y)*tan
      const z=low===high||p.getZ(k)>.5?r+high:low===null?-r:r+low
      p.setXYZ(k,x,y,z)
      uv.setXY(k,x/80,h/120)
    }
    geo.computeVertexNormals()
    const o=new T.Mesh(geo,m)
    o.name=label
    group.add(o)
  }
  function circle(j:number,d=0){
    const {x,h,r}=headers[j]
    const v=new T.Shape()
    for(let k=0;k<56;k++){
      const a=Math.PI*2*k/56,dx=(r+d)*Math.cos(a)
      const y=h+(r+d)*Math.sin(a)+.15*dx
      if(k)v.lineTo(x+dx,y);else v.moveTo(x+dx,y)
    }
    v.closePath()
    return v
  }
  function boundary(d:number){
    const v=new T.Shape(),a=1.5
    v.moveTo(d,d+a);v.lineTo(d+a,d);v.lineTo(80-d-a,d)
    v.lineTo(80-d,d+a);v.lineTo(80-d,120-a-d)
    v.lineTo(80-a-d,120-d);v.lineTo(d+a,120-d);v.lineTo(d,120-a-d)
    v.closePath()
    return v
  }
  // Inlet and diagonally opposite outlet are part of one unbroken recess.
  // The header tapers as branches draw from it. The collector widens in
  // the opposite direction. The inactive pair is outside the perimeter seal.
  function field(d:number){
    const outline=new T.Shape(),r=feed.r+.25+d
    for(const sign of [1,-1]){
      const xx=(x:number)=>X(sign===1?x:80-x)
      const yy=(h:number)=>sign===1?h:120-h
      const l=(x:number,h:number)=>outline.lineTo(xx(x),yy(h))
      const q=(x:number,y:number,x1:number,y1:number)=>outline.quadraticCurveTo(xx(x),yy(y),xx(x1),yy(y1))
      if(sign===1)outline.moveTo(xx(5-d),yy(106))
      else l(5-d,106)
      l(5-d,110.7+d)
      q(5-d,111.7+d,6-d,111.85+d)
      q(10-r,112+d,10-r,113.3+d)
      for(let k=0;k<=32;k++){
        const a=Math.PI*(1-k/32),dx=r*Math.cos(a)
        l(10+dx,feed.h+r*Math.sin(a)+.15*dx*(anode?-1:1))
      }
      l(10+r,113.3+d)
      q(10+r,112.15+d,14+d,112.05+d)
      l(73.45+d,109.6+d)
      q(75+d,109.55+d,75+d,108+d)
    }
    outline.closePath()
    return outline
  }
  const base=boundary(0)
  for(let j=0;j<4;j++)base.holes.push(circle(j))
  add('双极板基体与四角通孔',base,null,-.205,carbon)
  const outside=boundary(0)
  outside.holes.push(field(0))
  for(let j=0;j<4;j++)if(j!==inlet&&j!==outlet)outside.holes.push(circle(j))
  add('流场框与密封边',outside,-.205,0,carbon)
  const edge=boundary(.06)
  edge.holes.push(boundary(.225))
  add('金属封边',edge,0,.025,rim)
  const bed=field(0)
  bed.holes.push(circle(inlet),circle(outlet))
  const dye=metal('#ffffff',.29,.33),pixels=new Uint8Array(128*4)
  const from=new T.Color(feed.color),to=new T.Color(drain.color)
  for(let k=0;k<128;k++){
    const h=k/127
    const mix=T.MathUtils.smoothstep(h,.095,.92)
    const c=to.clone().lerp(from,mix)
    if(anode)c.lerp(new T.Color('#3eab85'),.83*4*mix*(1-mix))
    c.convertLinearToSRGB()
    pixels.set([c.r*255,c.g*255,c.b*255,255],k*4)
  }
  const map=new T.DataTexture(pixels,1,128)
  map.colorSpace=T.SRGBColorSpace
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  dye.map=map
  add(pole+'分配槽、并联沟槽与集气槽',bed,-.197,-.197,dye)
  // Physical lands finish at the membrane plane; the narrow shoulders show
  // where the gas passages open into the inlet and outlet manifolds.
  const count=28,pitch=70/count
  function lands(w:number,shorten:number){
    return Array.from({length:count-1},(_,j)=>{
      const u=(j+1)/count,x=X(5+pitch*(j+1))
      const a=11.6+1.4*(1-u)+shorten,b=108.4-1.4*u-shorten
      const f=new T.Shape()
      f.moveTo(x-w,a)
      f.quadraticCurveTo(x-w,a-.7,x,a-1.15)
      f.quadraticCurveTo(x+w,a-.7,x+w,a)
      f.lineTo(x+w,b)
      f.quadraticCurveTo(x+w,b+.7,x,b+1.15)
      f.quadraticCurveTo(x-w,b+.7,x-w,b)
      f.closePath()
      return f
    })
  }
  add('并联沟槽侧壁',lands(.71,0),-.205,-.045,rubber)
  add('双极板导电脊',lands(.61,.16),-.045,0,rib)
  add('导电脊接触面',lands(.48,.31),.004,.004,carbon)
  const groove=field(.58);groove.holes.push(field(.04))
  add('反应气密封垫槽',groove,0,.038,rubber)
  const gasket=field(.415);gasket.holes.push(field(.21))
  add(pole+'连续密封线',gasket,.038,.082,seal)
  for(const [j,port] of headers.entries()){
    const active=j===inlet||j===outlet
    if(!active){
      const guard=circle(j,.81)
      guard.holes.push(circle(j,.05))
      add(port.name+' · 隔离密封垫',guard,0,.068,rubber)
      const lip=circle(j,.72)
      lip.holes.push(circle(j,.59))
      add(port.name+' · 隔离压圈',lip,.068,.085,inlay)
    }
    const ring=circle(j,active ? .185 : .37)
    ring.holes.push(circle(j))
    const m=metal(port.color,.34,.3)
    add(port.name+' · 孔缘',ring,active?-.192:.069,active?-.165:.09,m)
    const liner=circle(j,.018)
    liner.holes.push(circle(j,-.002))
    add(port.name+' · 通孔衬套',liner,null,active?-.165:.088,m)
    const mark=circle(j,.049);mark.holes.push(circle(j,.01))
    add(port.name+' · 金属倒角',mark,active?-.163:.093,active?-.163:.093,bead)
  }
  group.userData={anode,channelCount:count,feed:feed.name,outlet:drain.name}
  return group
}
