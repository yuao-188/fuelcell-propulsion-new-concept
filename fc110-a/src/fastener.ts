import * as T from 'three'

// One coloured mesh per fastening pattern. The steel seat, turned head and
// recessed hex keyway share the same local axis (+Y) and an actual bore rim.
export function capScrew(radius:number, height:number, curvature=0){
 const p:number[]=[],c:number[]=[],ix:number[]=[]
 const n=24
 type Level=[number,number,boolean?]
 const pt=([h,r,hex]:Level,j:number)=>{
   const t=j*2*Math.PI/n
   const a=(t+Math.PI/6)%(Math.PI/3)-Math.PI/6
   const d=radius*r*(hex?Math.cos(Math.PI/6)/Math.cos(a):1)
   const z=d*Math.sin(t)
   const y=h*height+(!h&&curvature?Math.sqrt(curvature**2-z*z)-curvature:0)
   return [d*Math.cos(t),y,z]
 }
 const edge=(a:Level,b:Level,color:string)=>{
   const tint=new T.Color(color)
   for(let j=0;j<n;j++){
     const v=p.length/3
     for(const [level,k] of [[a,j],[b,j],[b,j+1],[a,j+1]] as const){
       p.push(...pt(level,k));c.push(tint.r,tint.g,tint.b)
     }
     ix.push(v,v+1,v+2,v,v+2,v+3)
   }
 }
 edge([0,1],[.13,1],'#455560')
 edge([.13,1],[.22,.96],'#c7d6df')
 edge([.22,.96],[.22,.71],'#9eafbb')
 edge([.22,.71],[.88,.71],'#b6c4d2')
 edge([.88,.71],[1,.62],'#e2ebf1')
 edge([1,.62],[1,.36,true],'#c7d7e3')
 edge([1,.36,true],[.56,.36,true],'#44535c')
 edge([.56,.36,true],[.56,0,true],'#1d252b')
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(p,3))
 g.setAttribute('color',new T.Float32BufferAttribute(c,3))
 g.setIndex(ix);g.computeVertexNormals()
 return g
}
