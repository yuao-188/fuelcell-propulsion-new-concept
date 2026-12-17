import * as T from 'three'

// X and R in mm. The two roots sit on stations 24 and 28 of the existing
// 40-step return bend. Each spline is tangent to the bend and the splitter.
type XR=[number,number]
const arc=(j:number):XR=>[740-19.5*Math.sin(j*Math.PI/40),108.5+19.5*Math.cos(j*Math.PI/40)]
function profile(outer:boolean,t:number):XR{
  const j=outer?28:24, a=j*Math.PI/40, [x,r]=arc(j)
  const d=outer?9:18, h=outer?59:56, u=1-t
  return [
    x*u**3+3*(x-d*Math.cos(a))*t*u**2+3*(outer?733.5:730)*t*t*u+747*t**3,
    r*u**3+3*(r-d*Math.sin(a))*t*u**2+h*t*t*(3-2*t)
  ]
}

// One unbroken annular fairing. Both return streams now merge upstream
// of this wall at the offset splitter nose, never through the fairing.
export function createBridge(half:boolean):T.Group{
  const group=new T.Group()
  group.name='首级回流连续过渡环'
  const n=56, sides=half?88:176
  const xr=[false,true].map(side=>Array.from({length:n+1},(_,i)=>profile(side,i/n)))
  const positions:number[]=[], indices:number[]=[]
  for(let s=0;s<2;s++)for(let i=0;i<=n;i++){
    const [x,r]=xr[s][i]
    for(let j=0;j<=sides;j++){
      const a=-Math.PI*j/88,b=positions.length/3,c=b-sides-1
      positions.push(x,r*Math.cos(a),r*Math.sin(a))
      if(i&&j){
        if(s)indices.push(c-1,b-1,b,c-1,b,c)
        else indices.push(c-1,b,b-1,c-1,c,b)
      }
    }
  }
  if(half){
    const outline=[...xr[0],...xr[1].slice().reverse(),arc(27),arc(26),arc(25)]
    const tris=T.ShapeUtils.triangulateShape(outline.map(([x,r])=>new T.Vector2(x,r)),[])
    for(const side of [1,-1]){
      const b=positions.length/3
      for(const [x,r] of outline)positions.push(x,r*side,0)
      for(const tri of tris)indices.push(...tri.map(j=>j+b))
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setIndex(indices);geo.computeVertexNormals()
  const body=new T.Mesh(geo,new T.MeshStandardMaterial({color:'#58798b',side:T.DoubleSide,metalness:.56,roughness:.31}))
  body.name='无孔整环导流壁'
  group.add(body)
  return group
}
