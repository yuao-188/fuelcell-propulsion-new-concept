import * as THREE from 'three';
import { cells as N, holes, length, starts, stages } from './design';

// All dimensions are millimetres.  The array is wrapped around X, with the
// two open channel faces normal to X.  The half view retains negative Z.
const delta=2*Math.PI/N, pitch=1.25, land=5;
const active=holes*pitch, width=active+2*land, seal=length-land;
type P = [number,number,number];

function material(metalness:number, roughness:number, map:THREE.Texture|null = null) {
  const m = new THREE.MeshStandardMaterial({side:THREE.DoubleSide, metalness, roughness, vertexColors:true, map});
  m.userData.keepColor = true;
  return m;
}

class Surface {
  positions:number[] = [];
  colours:number[] = [];
  uvs:number[] = [];
  indices:number[] = [];
  put([x,y,z]:P, c:THREE.Color, u=0, v=0) {
    this.positions.push(x,y,z);
    this.colours.push(c.r,c.g,c.b);
    this.uvs.push(u,v);
    return this.positions.length/3-1;
  }
  quad(a:P,b:P,c:P,d:P,tint:string,endTint=tint) {
    const ca = new THREE.Color(tint), cb = new THREE.Color(endTint);
    const n=this.put(a,ca,0,0);
    this.put(b,ca,1,0);this.put(c,cb,1,1);this.put(d,cb,0,1);
    this.indices.push(n,n+1,n+2,n,n+2,n+3);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.positions,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(this.colours,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.uvs,2));
    g.setIndex(this.indices); g.computeVertexNormals(); g.computeBoundingBox();
    return g;
  }
  add(group:THREE.Group,name:string,mat:THREE.Material) {
    // Each stage contains eight translated copies of the same annulus.
    const mesh=new THREE.InstancedMesh(this.geometry(),mat,starts.length);
    const position=new THREE.Matrix4();
    starts.forEach((x,i)=>mesh.setMatrixAt(i,position.makeTranslation(x,0,0)));
    mesh.instanceMatrix.needsUpdate=true;
    mesh.name=name;
    group.add(mesh);
  }
}

// The assembly uses a pitch-accurate, mip-filtered image for the
// channel mouths. The detail mesh below models each opening with real walls.
function atlas(w:number,h:number,sample:(u:number,v:number)=>number) {
  const a=new Uint8Array(w*h*4);
  for(let j=0;j<h;j++) for(let i=0;i<w;i++) {
    const p=sample((i+.5)/w,(j+.5)/h), k=(j*w+i)*4;
    a[k]=p>>16; a[k+1]=p>>8; a[k+2]=p; a[k+3]=255;
  }
  const t=new THREE.DataTexture(a,w,h);
  t.colorSpace=THREE.SRGBColorSpace;
  t.wrapS=THREE.RepeatWrapping;
  t.minFilter=THREE.LinearMipmapLinearFilter; t.magFilter=THREE.LinearFilter;
  t.generateMipmaps=true; t.anisotropy=4; t.needsUpdate=true;
  return t;
}

export function createStack(index:number,half:boolean) {
  const group = new THREE.Group();
  const {ri:r,ro:R}=stages[index];
  group.name='第'+(index+1)+'级 · 四对并联短堆';
  group.userData={packCount:starts.length,cellsPerPack:N,channelCountPerCell:holes,channelLength:length,clearAreaMm2:starts.length*N*holes};
  const mouth=new Surface(), collar=new Surface(), skirt=new Surface(), slice=new Surface();
  const n=half?N/2:N, a0=half?Math.PI:0;
  const stations=Array.from({length:n+1},(_,k)=>[Math.cos(a0+k*delta),Math.sin(a0+k*delta)]);
  {
    // Each face has a texel repeat for every individual wedge.
    function strip(s:Surface,a:number,b:number,c:number,d:number,col:string,step=1) {
      const color=new THREE.Color(col);
      for(let k=0;k<=n;k+=step){
        const [co,si]=stations[k];
        const j=s.put([a,b*co,b*si],color,k,0);
        s.put([c,d*co,d*si],color,k,1);
        if(k) s.indices.push(j-2,j,j+1,j-2,j+1,j-1);
      }
    }
    strip(mouth,0,r+5,0,R-5,'white');
    strip(mouth,length,r+5,length,R-5,'white');
    // Machined collars stay inside the two 5 mm lands.  Their shoulders
    // remain flush with the axial limits of the cartridge.
    for(const [radial,dir] of [[r,1],[R,-1]]) {
      strip(skirt,5,radial,length-5,radial,'white');
      for(const back of [false,true]) {
        const position=(x:number)=>back?length-x:x;
        const path:[number,number,string][]=[
          [0,5,'#1d3541'],[0,4.25,'#81979f'],[0,3.4,'#da9d5d'],
          [0,2.4,'#abbcc1'],[0,1,'#e0e8ea'],[1,0,'#899ca5'],
          [3.8,0,'#48616c'],[4.2,.36,'#283a42'],[4.55,.36,'#adb9be'],[5,0,'']
        ];
        for(let k=0;k<path.length-1;k++) {
          const [x,v,color]=path[k], [x2,v2]=path[k+1];
          strip(collar,position(x),radial+dir*v,position(x2),radial+dir*v2,color,3);
        }
      }
    }
    if(half) for(const dir of [1,-1]){
      const centre=length*.5;
      const p=(x:number,d:number):P=>[x,dir*(r+d),0];
      // Boundaries of the exposed repeat. The skew cut reveals both the
      // axial cooling webs and the membrane lying behind the plate.
      slice.quad(p(0,5),p(length,5),p(length,width-land),p(0,width-land),'white');
      for(const end of [0,width]){
        const e=end===0?1:-1;
        const points=[p(0,end+5*e),p(length,end+5*e),p(length,end+e),p(length-1,end),p(1,end),p(0,end+e)];
        const colour=new THREE.Color('#b2c3cb');
        const j=collar.put([centre,dir*(r+end+3*e),0],colour);
        points.forEach(point=>collar.put(point,colour));
        for(let k=0;k<6;k++) collar.indices.push(j,j+1+k,j+1+(k+1)%6);
      }
    }
  }
  const pattern=atlas(32,holes*8,(u,v)=>{
    const t=(r+land+active*v)*delta, z=Math.abs(u-.5)*t, y=Math.abs((v*holes)%1-.5)*pitch;
    if(Math.max(z,y)<.5) return Math.max(z,y)>.424?0x314854:0x132531;
    if(u<.052) return 0x407e81;
    if(u>.946) return 0x91a7ad;
    return z<.58?0x85959c:0x617681;
  });
  mouth.add(group,'双极板 · 方孔端面',material(.25,.48,pattern));
  const layers=atlas(32,2,u=>u<.11?0x23343b:u<.21?0xa1b2b7:u<.28?0x2a6266:u<.81?0x455966:0x617482);
  skirt.add(group,'周向叠片 · 内外缘',material(.38,.4,layers));
  collar.add(group,'内外缘密封环和铜嵌条',material(.7,.29));
  if(half) {
    const cut=atlas(94,holes*8,(u,v)=>{
      const edge=u-.14*(v-.5);
      if(edge>.56&&edge<.749)return edge<.59?0x397175:0x49a7a3;
      if(edge>=.749)return edge<.78?0x253842:0x485f68;
      const t=(v*holes)%1;
      return t<.14?0xb3c4ca:t<.26?0x7b929b:t<.75?0x2e414a:0x536e79;
    });
    slice.add(group,'局部剖面 · 轴向冷却孔与膜电极',material(.17,.49,cut));
  }
  return group;
}

// A real cut of the annular stack. Each cell's sides converge to the engine
// centre, but the cooling channels remain square and parallel over the entire length.
export function createDetail(index:number, expose=false) {
  const root = new THREE.Group();
  root.name='双极板 · '+holes+' 个轴向贯穿方孔';
  const r=stages[index].ri, z=(y:number)=>(r+y)*Math.tan(delta/2);
  const sides=new Surface(), wall=new Surface(), lips=new Surface();
  const core='#3e5863', plane='#526b77', bright='#8fa1aa', dark='#1c303a';
  // Two side webs bound the open slots. End faces divided into graphite,
  // current collector, sealing and membrane strips for the section view.
  const web=(h:number,sign:number) => sign*(z(h)-.23);
  const outside = (h:number,sign:number) => sign*z(h);
  for(const x of [0,length]) {
    for(const s of [-1,1]) {
      const limits=[(h:number)=>s*.5,(h:number)=>s*.56,(h:number)=>web(h,s),
        (h:number)=>s*(z(h)-.155),(h:number)=>s*(z(h)-.069),(h:number)=>outside(h,s)];
      const tints=[bright,plane,dark,s>0?'#52afa8':'#839da6',s>0?'#1c4649':'#394954'];
      for(let j=0;j<tints.length;j++) {
        const a=limits[j],b=limits[j+1];
        sides.quad([x,0,a(0)],[x,width,a(width)],[x,width,b(width)],[x,0,b(0)],tints[j]);
      }
    }
  }
  // Outer lands and the 0.25 mm webs leave exactly one 1 mm square every pitch.
  for(let j=0;j<=holes;j++){
    const a=j===0?0:5+pitch*j-.125, b=j===holes?width:5+pitch*j+.125;
    for(const x of [0,length]) {
      sides.quad([x,a,-.5],[x,b,-.5],[x,b,.5],[x,a,.5],j===0||j===holes?plane:'#728b95');
    }
  }
  for(const y of [0,width]) {
    const zz=z(y);
    sides.quad([0,y,-zz],[0,y,zz],[length,y,zz],[length,y,-zz],bright);
  }
  // In the single-plate view peel the outer skin over a middle block of channels.
  // This leaves their floors and 0.25 mm webs in place. In the nine-cell
  // close-up the skins are uncut and every channel is closed on four sides.
  const first=Math.round(holes*.125), last=Math.round(holes*.45);
  const y1=land+first*pitch, y2=land+last*pitch;
  if(expose){
    for(const y of [y1,y2]){
      sides.quad([5,y,.5],[seal,y,.5],[seal,y,z(y)],[5,y,z(y)],bright);
    }
    for(const x of [land,seal]){
      sides.quad([x,y1,.5],[x,y2,.5],[x,y2,z(y2)],[x,y1,z(y1)],plane);
    }
    for(let j=first;j<=last;j++){
      const y=5+j*pitch, lo=Math.max(y1,y-.125), hi=Math.min(y2,y+.125);
      sides.quad([land,lo,.5],[seal,lo,.5],[seal,hi,.5],[land,hi,.5],'#a9bfca');
    }
  }
  const turns=[0,.12,1.5,5,length-5,length-1.5,length-.12,length];
  const colours=['#79909b','#466271','#263e4b','#0e1c26','#0e1c26','#263e4b','#466271','#79909b'];
  for(let k=0;k<turns.length-1;k++){
    const x=turns[k],xx=turns[k+1];
    for(let i=0;i<holes;i++){
      const y=5.125+pitch*i;
      const coords=[[y,-.5],[y+1,-.5],[y+1,.5],[y,.5]];
      for(let j=0;j<4;j++) {
        if(expose&&k===3&&i>=first&&i<last&&j===2)continue;
        const [u,v]=coords[j],[a,b]=coords[(j+1)%4];
        wall.quad([x,u,v],[x,a,b],[xx,a,b],[xx,u,v],colours[k],colours[k+1]);
      }
    }
  }
  // Adjacent wedges share their contact faces. Close the two outside
  // faces and the centre plate so it can also be shown on its own.
  for(const s of [-1,1]) {
    const xs=[0,.45,1.25,4.7,5,length-5,length-4.7,length-1.25,length-.45,length];
    const tints=[bright,'#243b46',core,'#bf9253','#415967','#bf9253',core,'#243b46',bright];
    for(let j=0;j<xs.length-1;j++) {
      const x=xs[j],xx=xs[j+1];
      if(expose&&s===1&&j===4) {
        const area=(a:number,b:number,c:number,d:number,color:string)=>{
          lips.quad([x,a,z(a)],[xx,b,z(b)],[xx,d,z(d)],[x,c,z(c)],color);
        };
        area(0,0,y1,y1,core);
        const membrane=y2+4, reaction=membrane+16;
        area(y2,y2,membrane-2,membrane-2,bright);
        area(membrane-2,membrane-2,membrane,membrane+5,dark);
        area(membrane,membrane+5,reaction-2,reaction+3,'#48aba6');
        area(reaction-2,reaction+3,reaction,reaction+5,'#2b6c6d');
        area(width-land,width-land,width,width,plane);
        // Show the reaction-gas grooves facing the MEA, staggered from the
        // cooling-hole cut. They do not communicate with those openings.
        const p=(x:number,y:number,d=0):P=>[x,y,z(y)-d];
        const line=(x:number)=>reaction+5*(x-land)/(seal-land);
        let previous=land;
        for(let n=0;n<12;n++){
          const step=(seal-land-2)/12;
          const a=land+1+(n+.2)*step,b=a+.6*step;
          const u=line(a),v=line(b);
          const t=width-land-2-Math.abs(5.5-n)*.5;
          lips.quad(p(previous,line(previous)),p(a,u),p(a,width-land),p(previous,width-land),core);
          lips.quad(p(a,u),p(a,u,.105),p(a,t,.105),p(a,t),bright);
          lips.quad(p(a,u,.105),p(b,v,.105),p(b,t,.105),p(a,t,.105),'#233541');
          lips.quad(p(b,v,.105),p(b,v),p(b,t),p(b,t,.105),'#9eb5bc');
          lips.quad(p(a,u),p(a,u,.105),p(b,v,.105),p(b,v),core);
          lips.quad(p(a,t),p(a,t,.105),p(b,t,.105),p(b,t),bright);
          lips.quad(p(a,t),p(b,t),p(b,width-land),p(a,width-land),core);
          previous=b;
        }
        lips.quad(p(previous,line(previous)),p(seal,line(seal)),p(seal,width-land),p(previous,width-land),core);
        continue;
      }
      lips.quad([x,0,s*z(0)],[xx,0,s*z(0)],[xx,width,s*z(width)],[x,width,s*z(width)],tints[j]);
    }
  }
  const shellGeo=sides.geometry(), wallGeo=wall.geometry(), lipGeo=lips.geometry();
  const shellM=material(.34,.39), wallM=material(.12,.63), edgeM=material(.32,.42);
  const array=new THREE.Group();
  array.name='邻片';
  array.visible=!expose;
  root.add(array);
  const centreFace=new THREE.Mesh(lipGeo,edgeM);
  centreFace.name='本片侧壁'; root.add(centreFace);
  const add=(geo:THREE.BufferGeometry,mat:THREE.Material,name:string)=>{
    const middle=new THREE.Mesh(geo,mat);
    middle.name=name; root.add(middle);
    if(expose)return;
    const copies=new THREE.InstancedMesh(geo,mat,8);
    copies.name='邻片 · '+name;
    let k=0;
    for(let j=-4;j<=4;j++) if(j!==0) {
      const a=delta*j;
      const m=new THREE.Matrix4().makeRotationX(a);
      m.setPosition(0,r*(Math.cos(a)-1),r*Math.sin(a));
      copies.setMatrixAt(k++,m);
    }
    copies.instanceMatrix.needsUpdate=true;
    array.add(copies);
  };
  add(shellGeo,shellM,'叠片端面');
  add(wallGeo,wallM,holes+' 方孔内壁');
  if(expose)return root;
  // Split the rim by side and close only the two exposed outermost faces.
  for(const s of [-1,1]) {
    const geom=lipGeo.clone();
    const n=geom.index!.count/2;
    geom.setDrawRange(s<0?0:n,n);
    const face=new THREE.Mesh(geom,edgeM);
    const a=s*delta*4;
    face.rotation.x=a;
    face.position.set(0,r*(Math.cos(a)-1),r*Math.sin(a));
    face.name='边片外壁'; array.add(face);
  }
  return root;
}

