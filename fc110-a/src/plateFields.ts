import * as T from 'three'
import {stages} from './design'
import {headersFor} from './headers'

export type V=[number,number,number]

// The two wall tapers differ. Hold slot widths in millimetres and allow only
// the webs to absorb the change in radial pitch at each axial station.
// The angular extent is referenced to the middle of the generator, so that
// the circumferential height there is 1.60 mm and follows the local radius
// elsewhere on the cone.
export function slotField(i:number) {
  const {name,holes,span,midR,ri,ro,width,height,innerAt,outerAt}=stages[i]
  const breadth=ro-ri
  const breadthAt=(x:number)=>outerAt(x)-innerAt(x)
  const edge=1.20
  const halfAngle=height/(2*midR)
  const port=headersFor(i)[1]
  const gallery=port.h+port.r+.75
  if(gallery>=breadth/2)throw Error(name+'流道几何无效')
  // Retain a continuous seal around each circumferential gallery. The smooth
  // local shoulders leave the central sloping run and both end openings nominal.
  function land(x:number) {
    const d=Math.abs(Math.min(x,span-x)-port.x)
    const q=T.MathUtils.clamp((11.5-d)/8,0,1)
    return edge+(gallery-edge)*q*q*(3-2*q)
  }
  const pitchAt=(x:number)=>(breadthAt(x)-2*land(x))/holes
  const pitch=pitchAt(span/2),web=pitch-width
  const throat=(x:number,u:number)=>{
    if(u===0)return land(x)
    if(u===1)return breadthAt(x)-land(x)
    const centre=Math.floor(u*holes)+.5
    return land(x)+pitchAt(x)*centre+(u*holes-centre)*pitch
  }
  const sub=[0,2.5,3.5,4.5,5,5.5,6.5,7.5,8.5,9.5,10.5,14,17.5,18.5,19.5,20.5,21.5,22.5,23.5,24.5,25.5]
  const stations=[...sub,...sub.map(x=>span-x).reverse()]
  if(stations.some(x=>pitchAt(x)<=width))throw Error(name+'冷却孔间距不足')
  const rows=Array.from({length:holes},(_,j)=>{
    const middle=(j+.5)/holes, half=width/(2*pitch*holes)
    return {low:middle-half,high:middle+half}
  })
  return {breadth,breadthAt,edge,pitch,pitchAt,web,halfAngle,land,throat,stations,rows}
}

// Repeating mipmapped mouth pattern prevents tens of thousands of narrow
// apertures from aliasing as the user zooms out. UV scaling is per individual
// plate, including the two plates split by the section. The cut bores use
// explicit floor, sidewall and opening geometry instead.
export const textureSpan=2.8
export function apertureMap(i:number,xEnd:number) {
  const {width,holes,height}=stages[i]
  const pitch=slotField(i).pitchAt(xEnd)
  const w=80,h=holes*32, pixels=new Uint8Array(w*h*4)
  for(let y=0;y<h;y++){
    const radial=width/2-Math.abs(((y+.5)/32)%1-.5)*pitch
    for(let x=0;x<w;x++){
      const lateral=height*.5-Math.abs((x+.5)/w-.5)*textureSpan
      const depth=Math.min(lateral,radial)
      const c=depth>.13 ? 0x0c1922 : depth>.035?0x24343d : depth>0 ? 0x3f5560 :
          depth>-.036 ? 0x9cadaf : lateral<-.18 ? 0x2c3942 : 0x71828c
      const p=(y*w+x)*4
      pixels[p]=c>>16;pixels[p+1]=c>>8;pixels[p+2]=c;pixels[p+3]=255
    }
  }
  const map=new T.DataTexture(pixels,w,h)
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.anisotropy=8
  map.needsUpdate=true
  return map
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
