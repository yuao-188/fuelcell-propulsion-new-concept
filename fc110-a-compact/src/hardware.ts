import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {capScrew} from './fastener'
import {coverRadius} from './mixer'
import {stages} from './design'

const rad=Math.PI/180
const seal='#263948',gun='#536976',iron='#778e9e',steel='#a9bbc7',al='#c3d1d9'
type P=[number,number,number]

// All coordinates are local to a radial mounting pad. Batch the small parts
// into one vertex-coloured mesh per casing without losing their edge normals.
function kit(name:string){
  const root=new T.Group()
  root.name=name
  const points:number[]=[],normals:number[]=[],colors:number[]=[],indices:number[]=[]
  let tilt=0
  function clock(deg:number){tilt=deg*rad}
  function add(g:T.BufferGeometry,c=steel){
    g.rotateX(tilt)
    const pos=g.getAttribute('position'),rgb=g.getAttribute('color'),n=g.getAttribute('normal')
    const base=points.length/3,t=new T.Color(c)
    for(let k=0;k<pos.count;k++){
      points.push(pos.getX(k),pos.getY(k),pos.getZ(k))
      normals.push(n.getX(k),n.getY(k),n.getZ(k))
      if(rgb)colors.push(rgb.getX(k),rgb.getY(k),rgb.getZ(k))
      else colors.push(t.r,t.g,t.b)
    }
    const ix=g.getIndex()
    for(let k=0;k<(ix?ix.count:pos.count);k++)indices.push(base+(ix?ix.getX(k):k))
    g.dispose()
  }
  function finish(){
    if(!indices.length)return root
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(points,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.setIndex(indices)
    const m=new T.MeshStandardMaterial({vertexColors:true,metalness:.70,roughness:.32})
    m.userData.keepColor=true
    const detail=new T.Mesh(g,m)
    detail.name=name;root.add(detail)
    return root
  }
  function box(x:number,y:number,z:number,l:number,h:number,w:number,r:number,c:string){
    const g=r?new RoundedBoxGeometry(l,h,w,1,r):new T.BoxGeometry(l,h,w)
    add(g.translate(x,y,z),c)
  }
  // Contoured feet mate with the true local outer radius. Pad tops can be
  // tangent flats for an instrument or concentric for a removable cover.
  function pad(x:number,l:number,w:number,round:number,lo:(u:number)=>number,hi:number|((u:number)=>number),c:string){
    const g=new T.BufferGeometry(),p:number[]=[],idx:number[]=[]
    const z=w/2-round,steps=Math.max(1,Math.ceil((2*z)/6)),n=Math.ceil(l/12)
    // Radial strips limit chord error at the middle of wide cover plates.
    const rings:number[][]=[]
    for(let j=4;j>=1;j--){
      const t=j*Math.PI/8
      rings.push([-z-round*Math.sin(t),l/2-round*(1-Math.cos(t))])
    }
    for(let j=0;j<=steps;j++)rings.push([z*(2*j/steps-1),l/2])
    for(let j=1;j<=4;j++)rings.push([-rings[4-j][0],rings[4-j][1]])
    function vertex(k:number,h:number,t:number){
      const [v,b]=rings[k],u=x+(2*t/n-1)*b
      if(h&&typeof hi==='number')p.push(u,hi,v)
      else{
        const r=h?(hi as (x:number)=>number)(u):lo(u)
        p.push(u,r*Math.cos(v/r),r*Math.sin(v/r))
      }
    }
    function strip(m:number,nx:number,flip:boolean,emit:(j:number,i:number)=>void){
      for(let j=0;j<=m;j++)for(let i=0;i<=nx;i++){
        const d=p.length/3,a=d-nx-2,b=a+1,f=d-1
        emit(j,i)
        if(i&&j)flip?idx.push(a,f,d,a,d,b):idx.push(a,b,d,a,d,f)
      }
    }
    for(const s of [0,1]){
      strip(rings.length-1,n,!!s,(k,t)=>vertex(k,s,t))
      strip(rings.length-1,1,!s,(k,h)=>vertex(k,h,s*n))
      strip(1,n,!s,(h,t)=>vertex(s*(rings.length-1),h,t))
    }
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setIndex(idx);g.computeVertexNormals();add(g,c)
  }
  function screw(x:number,y:number,z:number,r:number,h:number){
    add(capScrew(r,h).translate(x,y,z))
  }
  function bar(a:P,b:P,r:number,c:string,n=20,top=r){
    const v=new T.Vector3(...a),t=new T.Vector3(...b).sub(v)
    const g=new T.CylinderGeometry(top,r,t.length(),n)
    v.addScaledVector(t,.5)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),t.normalize()))
    add(g.translate(v.x,v.y,v.z),c)
  }
  function wire(path:P[],r:number,c:string){
    const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)))
    add(new T.TubeGeometry(curve,path.length*4,r,10,false),c)
  }
  return {clock,add,box,pad,screw,bar,wire,finish}
}

const skin=612.13379
const fanR=()=>skin
export function fanHardware(half:boolean):T.Group{
  const {clock,add,box,pad,screw,bar,wire,finish}=kit('前机匣 · 上部附件、双耳支座与探头线束')
  // Offset the removable housing to the far side of the section plane.
  const top=-8.5
  clock(top)
  pad(139,161,146,17,fanR,skin+4,seal)
  box(139,skin+7,0,159,6,144,3,steel)
  for(const x of [72,206])for(const z of [-57,57])screw(x,skin+10,z,6,5)
  box(139,skin+15,0,126,10,111,4,gun)
  box(139,skin+38,0,116,42,102,6,iron)
  for(const x of [87,139,191])box(x,skin+38,0,5,40,108,2,steel)
  box(139,skin+60,0,122,2,108,.8,seal)
  box(139,skin+63.5,0,124,5,110,2,al)
  box(139,skin+67,0,78,2,73,.9,steel)
  for(const x of [86,139,192])for(const z of [-45,45])screw(x,skin+66,z,4.1,2.5)
  // Adjacent cylindrical connector mounted on its own foot beyond the
  // stator bands. The two end collars and recessed face share one axis.
  pad(325,67,86,10,fanR,skin+6,iron)
  box(325,skin+14,0,46,16,48,5,gun)
  for(const x of [300,350])for(const z of [-32,32])screw(x,skin+6,z,4,3)
  const barrel=(a:number,b:number,r:number,c:string,n=32)=>bar([a,skin+43,0],[b,skin+43,0],r,c,n)
  barrel(197,213,18,seal);barrel(209,220,22,steel,8);barrel(220,237,17,gun)
  barrel(237,248,21,al,12);barrel(248,257,25,iron);barrel(257,347,29,steel)
  for(const x of [260,287,339]){
    barrel(x,x+2,29.8,seal);barrel(x+2,x+7,31,al)
  }
  barrel(347,352,28,iron);barrel(352,357,22,gun,8);barrel(357,360,16,seal)
  barrel(360,361,13,'#a65832')
  const port=(x:number,a:number,b:number,r:number,c:string,n=18)=>bar([x,skin+38,a],[x,skin+38,b],r,c,n)
  for(const x of [110,168]){
    port(x,51,57,12,gun,8);port(x,57,64,10,al);port(x,64,69,10,iron,12)
    port(x,69,75,8,seal)
  }
  // Clevis ears on the rear rim. The eye, washer and bushing share
  // a through bore; there is no painted imitation of a mounting hole.
  for(const a of half?[-62,-118]:[-62,-118,62,118]){
    clock(a)
    pad(327,65,86,10,fanR,skin+6,iron)
    box(327,skin+8,0,62,4,84,1,steel)
    for(const x of [304,350])for(const z of [-33,33])screw(x,skin+10,z,4.6,3)
    for(const z of [-15,15]){
      const e=new T.Shape()
      e.moveTo(-27,-28);e.lineTo(-16,4);e.quadraticCurveTo(-14,16,0,16)
      e.quadraticCurveTo(14,16,16,4);e.lineTo(27,-28);e.closePath()
      const b=new T.Path();b.absarc(0,0,9,0,2*Math.PI,false);e.holes.push(b)
      const geom=new T.ExtrudeGeometry(e,{depth:8,curveSegments:12,bevelSegments:2,bevelSize:1,bevelThickness:1})
      add(geom.translate(327,skin+39,z-4),al)
      const bush=new T.Shape();bush.absarc(0,0,9,0,2*Math.PI,false)
      const bore=new T.Path();bore.absarc(0,0,6.75,0,2*Math.PI,false);bush.holes.push(bore)
      add(new T.ExtrudeGeometry(bush,{depth:13,bevelEnabled:false,curveSegments:12}).translate(327,skin+39,z-6.5),gun)
    }
  }
  if(!half){
    // Two constant-radius looms descend from glands on the far-side box
    // and cross the stator hoops on raised saddles to the sensor heads.
    const point=(x:number,r:number,t:number):P=>[x,r*Math.cos(t*rad),r*Math.sin(t*rad)]
    const cableR=skin+15
    for(const [x,end] of [[110,51],[168,42]]){
      const path:P[]=[point(x,Math.hypot(skin+38,75),top+Math.atan2(75,skin+38)/rad),
        point(x,652,1),point(x,633,5)]
      for(let a=9;a<end-4;a+=4)path.push(point(x,cableR,a))
      path.push(point(x,cableR,end-4),point(x+9,cableR,end-1.55),
        point(x+36,cableR,end),point(209,cableR,end),point(259,cableR,end),point(304,cableR,end))
      clock(0);wire(path,3.8,gun)
      for(const [station,theta,axial] of [[x,21,0],[259,end,1]]){
        clock(theta)
        pad(station,axial?15:33,axial?33:15,4,fanR,skin+10,iron)
        box(station,skin+10.5,0,axial?13:30,1,axial?30:13,.4,steel)
        for(const side of [-1,1])screw(station+(axial?0:11*side),skin+11,axial?11*side:0,2.6,2.2)
        if(axial)bar([station-5,cableR,0],[station+5,cableR,0],5.5,al)
        else bar([station,cableR,-5],[station,cableR,5],5.5,al)
      }
      clock(end)
      pad(329,51,46,10,fanR,skin+4,iron)
      for(const side of [-1,1])screw(329+side*17,skin+4,side*14,3.5,2.6)
      bar([329,skin+4,0],[329,skin+10,0],16,al,12)
      bar([329,skin+10,0],[329,skin+22,0],12,iron,8)
      bar([329,skin+22,0],[329,skin+25,0],10.5,seal)
      bar([329,skin+25,0],[329,skin+28,0],9,steel,6)
      bar([304,cableR,0],[318,cableR,0],6.5,steel)
      bar([309,cableR,0],[315,cableR,0],8,al,6)
    }
  }
  return finish()
}

export function moduleHardware(i:number,half:boolean):T.Group{
  const st=stages[i]
  const {clock,pad,add,bar,finish}=kit(st.name+' · 取气段检修与测压接口')
  if(i===3)return finish()
  const skinAt=(x:number)=>coverRadius(i,x)
  const a=st.lead+25,b=st.pack-25,centre=(a+b)/2
  const skinOffset=(h:number)=>(x:number)=>skinAt(x)+h
  function panel(x:number,deg:number,l:number,w:number){
    if(half&&deg>0)return
    clock(deg)
    pad(x,l,w,7,skinAt,skinOffset(.75),seal)
    pad(x,l-1.8,w-1.8,6,skinOffset(.75),skinOffset(2.1),steel)
    for(const u of [-l/2+6,0,l/2-6])for(const v of [6-w/2,w/2-6]){
      const r=skinAt(x+u)+2.1
      add(capScrew(2.15,1.25,r).translate(x+u,r,0).rotateX(v/r))
    }
  }
  function tap(x:number,deg:number){
    if(half&&deg>0)return
    clock(deg)
    const r=skinAt(x)
    pad(x,33,32,10,skinAt,r+2.3,iron)
    for(const s of [-1,1])add(capScrew(2.3,1.6).translate(x+10*s,r+2.3,9*s))
    const plug=(y:number,t:number,d:number,c:string,k=24)=>bar([x,r+y,0],[x,r+t,0],d,c,k)
    plug(2.3,3.5,10,al);plug(3.5,5,8.4,seal);plug(5,8,8.4,steel,6)
    plug(8,9,6.2,gun);plug(9,10,4,iron,8)
  }
  if(i===0){
    panel(centre,62,78,55);tap(centre+21,103);tap(centre-18,-56)
  }else if(i===1){
    tap(centre-18,54);panel(centre,-117,64,46)
  }else{
    panel(centre-6,106,70,49);tap(centre+18,74);panel(centre,-51,61,47)
  }
  return finish()
}
