import * as T from 'three'
import {stages} from './design'
import {headersFor} from './headers'

export type V=[number,number,number]

// Each passage bifurcates once, midway between the two flat faces. Both
// daughters share their parent's circumferential height at the local mean
// radius. Shift the pitches locally around each sealed gas manifold.
export function slotField(i:number) {
  const {name,holes,outletHoles,span,innerAt,ri,ro,width,height}=stages[i]
  const breadth=ro-ri, edge=1.20
  const halfAngleAt=(x:number)=>height/(2*innerAt(x)+breadth)
  const port=headersFor(i)[1]
  const gallery=port.h+port.r+.75
  if(outletHoles!==holes*2||gallery>=breadth/2)throw Error(name+'流道几何无效')
  function land(x:number) {
    const d=Math.abs(Math.min(x,span-x)-port.x)
    const q=T.MathUtils.clamp((11.5-d)/8,0,1)
    return edge+(gallery-edge)*q*q*(3-2*q)
  }
  const pitchAt=(x:number)=>(breadth-2*land(x))/holes
  const split=span/2, run=Math.min(8,span*.055)
  // Round the leading edge of each dividing rib. At the exit its top
  // width equals the land between successive pairs of daughter channels.
  const ribAt=(x:number)=>{
    const t=T.MathUtils.clamp((x-split)/run,0,1)
    return .5*(pitchAt(x)-width)*Math.sqrt(t*(2-t))*(.4+.6*t*t*(3-2*t))
  }
  function section(x:number) {
    const margin=land(x), pitch=pitchAt(x), rib=ribAt(x)
    if(pitch<=width)throw Error(name+'冷却孔间距不足')
    const rows=Array.from({length:holes},(_,j)=>{
      const c=margin+(j+.5)*pitch
      const a=c-rib/2,b=c+rib/2
      return {low:a-width/2,a,b,high:b+width/2}
    })
    return {x,margin,rows}
  }
  const sub=[0,2.5,3.5,4.5,5,5.5,6.5,7.5,8.5,9.5,10.5,14,17.5,18.5,19.5,20.5,21.5,22.5,23.5,24.5,25.5]
  const nose=[0,.009,.03,.075,.16,.28,.43,.59,.75,.89,1].map(t=>split+run*t)
  const stations=[...sub,...nose,...sub.map(x=>span-x).reverse()]
  return {breadth,edge,halfAngleAt,land,pitchAt,split,ribAt,section,stations}
}

// One repeating cell per texture keeps every mip level aligned, even at
// 184 outlet rows. Exposed half channels are real open geometry up close.
export const textureSpan=2.8
function repeatTexture(w:number,h:number,colour:(u:number,v:number)=>number) {
  const pixels=new Uint8Array(w*h*4)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const c=colour((x+.5)/w,(y+.5)/h)
    const p=(y*w+x)*4
    pixels[p]=c>>16;pixels[p+1]=c>>8;pixels[p+2]=c;pixels[p+3]=255
  }
  const map=new T.DataTexture(pixels,w,h)
  map.wrapT=T.RepeatWrapping
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.anisotropy=8
  map.needsUpdate=true
  return map
}
export function apertureMap(i:number,xEnd:number) {
  const {width,height}=stages[i],field=slotField(i)
  const ratio=xEnd>field.split?2:1, pitch=field.pitchAt(xEnd)/ratio
  return repeatTexture(128,64,(u,v)=>{
    const radial=width/(2*ratio)-Math.abs(v-.5)*pitch
    const lateral=height*.5-Math.abs(u-.5)*textureSpan
    const depth=Math.min(lateral,radial)
    return depth>.13 ? 0x0c1922 : depth>.035?0x24343d : depth>0 ? 0x3f5560 :
          depth>-.036 ? 0x9cadaf : lateral<-.18 ? 0x2c3942 : 0x71828c
  })
}

// Below a few pixels per passage, draw a filtered version of the same
// bifurcating section instead of undersampling the fine ribs.
export function sectionMap(i:number) {
  const {span,width}=stages[i],h=slotField(i)
  return repeatTexture(512,96,(u,v)=>{
    const x=span*u,pitch=h.pitchAt(x),rib=h.ribAt(x)
    const pos=Math.abs(v-.5)*pitch-rib/2
    if(pos<0)return 0xb1c5cc
    if(pos>width/2)return 0x869da8
    if(pos>width/2-.052||rib>0&&pos<.052)return 0x536c7c
    return 0x172b38
  })
}

export class Surface {
  positions:number[]=[]
  colours:number[]=[]
  uvs:number[]=[]
  indices:number[]=[]
  tint=new T.Color()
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
  add(parent:T.Group,name:string,metalness:number,roughness:number,map:T.Texture|null=null) {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colours,3))
    if(map)g.setAttribute('uv',new T.Float32BufferAttribute(this.uvs,2))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    const material=new T.MeshStandardMaterial({side:T.DoubleSide,metalness,roughness,vertexColors:true,map})
    material.userData.keepColor=true
    const mesh=new T.Mesh(g,material)
    mesh.name=name;parent.add(mesh)
    return mesh
  }
}
