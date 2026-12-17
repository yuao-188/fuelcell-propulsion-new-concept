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

export function createBridge(half:boolean):T.Group{
  const group=new T.Group()
  group.name='首级回流弧形过渡环 · 16 窗'
  const count=16, pitch=2*Math.PI/count, n=64, start=13, end=55
  const positions:number[]=[], faces:number[]=[], edges:number[]=[], cuts:number[]=[]
  const xr=[false,true].map(side=>Array.from({length:n+1},(_,i)=>profile(side,i/n)))
  // Four gently rounded corners per port. Two solid half webs meet on
  // each section plane. At both ends the angular grid matches the adjacent 176 divisions.
  function margin(i:number){
    const u=Math.max(0,Math.min(1,Math.min(i-start,end-i)/4))
    return (2-Math.sqrt(u*(2-u)))/11
  }
  function emit(stream:number[],[x,r]:XR,theta:number){
    stream.push(x,r*Math.cos(theta),r*Math.sin(theta))
  }
  for(let k=0;k<(half?count/2:count);k++){
    const base=positions.length/3
    const at=(s:number,i:number,j:number)=>base+(s*(n+1)+i)*12+j
    for(let s=0;s<2;s++)for(let i=0;i<=n;i++)for(let j=0;j<=11;j++){
      const m=margin(i)
      const u=j<2?j*m/2:j>9?1-(11-j)*m/2:m+(1-2*m)*(j-2)/7
      emit(positions,xr[s][i],-pitch*(k+u))
      if(i===n||j===11||(i>=start&&i<end&&j>=2&&j<9))continue
      const a=at(s,i,j), b=a+12
      if(s) faces.push(a,b,b+1,a,b+1,a+1)
      else faces.push(a,b+1,b,a,a+1,b+1)
    }
    // Close all four reveals of each window without a hidden face across it.
    function reveal(i:number,j:number,ii:number,jj:number){
      for(const p of [at(0,i,j),at(0,ii,jj),at(1,ii,jj),at(0,i,j),at(1,ii,jj),at(1,i,j)]){
        edges.push(positions[3*p],positions[3*p+1],positions[3*p+2])
      }
    }
    for(let i=start;i<end;i++){reveal(i,2,i+1,2);reveal(i+1,9,i,9)}
    for(let j=2;j<9;j++){reveal(start,j+1,start,j);reveal(end,j,end,j+1)}
  }
  function mesh(name:string,data:number[],color:string,index?:number[]){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(data,3))
    if(index)geo.setIndex(index)
    geo.computeVertexNormals()
    const part=new T.Mesh(geo,new T.MeshStandardMaterial({color,side:T.DoubleSide,metalness:.56,roughness:.31}))
    part.name=name
    group.add(part)
  }
  mesh('短回流通窗与长回流导流曲面',positions,'#557689',faces)
  mesh('通窗内缘',edges,'#9fb2bb')
  if(half){
    const outline=[...xr[0],...xr[1].slice().reverse(),arc(27),arc(26),arc(25)]
    const tris=T.ShapeUtils.triangulateShape(outline.map(([x,r])=>new T.Vector2(x,r)),[])
    for(const angle of [0,-Math.PI])for(const tri of tris)for(const j of tri)emit(cuts,outline[j],angle)
    mesh('过渡环剖面',cuts,'#abc2cc')
  }
  // Full-ring axial projection of the unobstructed cross-through band.
  const high=Math.min(xr[0][start+4][1],xr[1][start+4][1])
  const low=Math.max(xr[0][end-4][1],xr[1][end-4][1])
  group.userData={windows:count,clearBandMm2:Math.PI*(high**2-low**2)*(1-2*margin(start+4))}
  return group
}
