import * as THREE from 'three';
import {stages} from './design'

const PI = Math.PI, COUNT = 48;
const coldCm2 = [118.6, 120, 121.3, 122.6, 123.8];
const hotCm2 = [480.1, 478.6, 477.3, 476, 474.9];
const clamp = (t:number) => Math.max(0,Math.min(1,t));
const ease = (t:number) => {t=clamp(t); return t*t*(3-2*t);};
const blend = (a:number,b:number,t:number) => a+(b-a)*t;

// The narrow outside slot needs shallow crests and deeper inward lobes.
// E[(1+sin u)^4] = 35/8, E[(1+sin u)^8] = 12870/256.
// Zero mean and zero deflection on both meridional section planes.
const fourth = 35/8;
const phase = Math.asin(Math.pow(fourth,.25)-1);
const waveVariance = (12870/256)/(fourth*fourth)-1;
function lobe(theta:number) {
  const v=1+Math.sin(COUNT*theta+phase);
  return 1-v*v*v*v/fourth;
}

export function mixerDims(i:number,cool:boolean) {
  const R=stages[i].r;
  const cold=i===4&&cool?157.9:coldCm2[i];
  const hot=i===4&&cool?344.0:hotCm2[i];
  const halfGap=(cold+hot)*100/(4*PI*R);
  const minR=R-halfGap, maxR=R+halfGap;
  const amp=Math.min(.73*cold,.31*hot)*100/(2*PI*R);
  // Area is proportional to mean r², not the square of mean r.
  const split=Math.sqrt(minR*minR+hot*100/PI-amp*amp*waveVariance);
  const exit=35;
  return {R,cold,hot,halfGap,minR,maxR,split,amp,exit,lobes:COUNT};
}
type Dimensions=ReturnType<typeof mixerDims>;
function profile(d:Dimensions,x:number,w:number) {
  const a=ease(x/100);
  const b=clamp((x-190)/232);
  // Blend both ends of the straight-sided 232 mm diffuser into its lands.
  const t=b<.08?b*b/.16:b>.92?(.92-(1-b)*(1-b)/.16):b-.04;
  const h=blend(d.halfGap,d.exit,t/.92);
  const outer=x<100?blend(d.R+40,d.maxR,a):d.R+h;
  const inner=x<100?blend(d.R-46,d.minR,a):d.R-h;
  const divider=blend(d.R+5,d.split,a)+w*d.amp*ease((x-10)/90);
  return {inner,outer,divider};
}
export function mixerProfile(i:number,cool:boolean,x:number,theta=0) {
  return profile(mixerDims(i,cool),x,lobe(theta));
}

type Part='whole'|'sector'|'lobes';
type Rim = (x:number,w:number)=>number;
type Strip = {positions:number[];indices:number[]};
const geometry = ():Strip=>({positions:[],indices:[]});
function point(g:Strip,x:number,r:number,t:number) {
  g.positions.push(x,r*Math.cos(t),r*Math.sin(t));
}
function face(g:Strip,a:number,b:number,c:number,d:number,flip:boolean) {
  if(flip)g.indices.push(a,c,b,a,d,c);
  else g.indices.push(a,b,c,a,c,d);
}
function finish(g:Strip) {
  const geom=new THREE.BufferGeometry();
  geom.setAttribute('position',new THREE.Float32BufferAttribute(g.positions,3));
  geom.setIndex(g.indices);
  geom.computeVertexNormals();
  return geom;
}

export function createMixer(i:number,half:boolean,cool:boolean,part:Part='whole'):THREE.Group {
  const d=mixerDims(i,cool);
  const group=new THREE.Group();
  group.name=(i===0?'一级自回流':('一二三四五'[i-1]+'至'+'一二三四五'[i]+'级'))+' · 环形波瓣引射器';
  group.userData={...d,part};
  const from=part!=='whole'?-PI/8:half?-PI:0;
  const to=part==='lobes'?PI/8:part==='sector'||half?0:2*PI;
  const cut=half||part!=='whole';
  const waves=Math.round((to-from)*COUNT/(2*PI));
  const angle=(k:number,n:number)=>from+(to-from)*k/n;
  const metal=(color:string,metalness:number,roughness:number)=>{
    const m=new THREE.MeshStandardMaterial({color,metalness,roughness,side:THREE.DoubleSide});
    // Keep the recessed surfaces distinguishable on the axial section in studio light.
    if(part==='sector'){m.emissive.copy(m.color);m.emissiveIntensity=.095;}
    m.userData.keepColor=true;
    return m;
  };
  const add=(name:string,g:Strip,m:THREE.Material)=>{
    if(!g.indices.length)return;
    const mesh=new THREE.Mesh(finish(g),m);
    mesh.name=name;
    group.add(mesh);
  };

  // Separate skins, lands and axial cut edges maintain sharp, closed profiles.
  function skin(g:Strip,xs:number[],f:Rim,n:number,flip=false) {
    const offset=g.positions.length/3;
    for(let j=0;j<xs.length;j++) {
      for(let k=0;k<=n;k++) {
        const t=angle(k,n);
        point(g,xs[j],f(xs[j],lobe(t)),t);
        if(j>0&&k>0) {
          const c=offset+j*(n+1)+k;
          face(g,c-n-2,c-n-1,c,c-1,flip);
        }
      }
    }
  }
  function edge(g:Strip,xs:number[],a:Rim,b:Rim,n:number,noTip=false) {
    for(const end of [0,1]) {
      if(!end||!noTip) {
        const x=xs[end?xs.length-1:0];
        for(let k=0;k<=n;k++){
          const t=angle(k,n),w=lobe(t);
          const m=g.positions.length/3;
          point(g,x,a(x,w),t);point(g,x,b(x,w),t);
          if(k>0)face(g,m-2,m,m+1,m-1,!!end);
        }
      }
      if(cut) {
        const t=end?to:from,w=lobe(t);
        for(let j=0;j<xs.length;j++) {
          const m=g.positions.length/3,x=xs[j];
          point(g,x,a(x,w),t);point(g,x,b(x,w),t);
          if(j>0)face(g,m-2,m,m+1,m-1,!end);
        }
      }
    }
  }

  // A two-sided tapered foil terminates in a knife edge exactly at x=100.
  const n=waves*(part==='whole'?16:48);
  const bladeR=(x:number,w:number)=>profile(d,x,w).divider;
  const gauge=(x:number)=>.95*(1-.73*ease(x/100))*(1-clamp((x-94)/6));
  const low:Rim=(x,w)=>bladeR(x,w)-gauge(x);
  const high:Rim=(x,w)=>bladeR(x,w)+gauge(x);
  const foil=geometry(),lips=geometry();
  const origin=[0,2,8,16,26,35,45,55,65,75,84,90,94,97.4];
  skin(foil,origin,high,n);skin(foil,origin,low,n,true);
  skin(lips,[97.4,100],high,n);skin(lips,[97.4,100],low,n,true);
  edge(lips,[...origin,100],low,high,n,true);
  add('波瓣隔板 · 48 瓣',foil,metal('#c47c3e',.65,.30));
  add('波瓣尾缘与剖口',lips,metal('#ffcc7b',.50,.24));
  if(part==='lobes')return group;

  const wallN=waves*(part==='sector'?24:4);
  const jacket=geometry(),liner=geometry(),coldSide=geometry(),hotSide=geometry();
  const lands=geometry(),trim=geometry(),seals=geometry();
  const outer:Rim=(x)=>profile(d,x,0).outer;
  const inner:Rim=(x)=>profile(d,x,0).inner;
  const outerBack:Rim=(x,w)=>outer(x,w)+2.8;
  const innerBack:Rim=(x,w)=>inner(x,w)-2.8;
  const xs=[0,2,5,9,14,20,27,35,43,51,59,67,75,83,90,95,100,125,155,174,182,189,190,195,200,204,208.56,280,355,403.44,408,412,417,422];
  skin(jacket,xs,outerBack,wallN);
  skin(liner,xs,innerBack,wallN,true);
  skin(coldSide,xs,outer,wallN,true);
  skin(hotSide,xs,inner,wallN);
  edge(lands,xs,outer,outerBack,wallN);
  edge(lands,xs,innerBack,inner,wallN);
  // Rolled mounting bands lie completely outside the air passages.
  const band=(x:number,len:number,h:number,g:Strip,sign:number)=>{
    const body=sign>0?outerBack:innerBack;
    const bevel=Math.min(h*.63,len*.26);
    const stations=[x,x+bevel,x+len-bevel,x+len];
    const cap:Rim=(p,w)=>body(p,w)+sign*(h-Math.max(0,bevel-Math.min(p-x,x+len-p)));
    const rim:Rim=(p,w)=>body(p,w)-sign*.08;
    skin(g,stations,cap,wallN,sign<0);
    if(sign>0)edge(g,stations,rim,cap,wallN);
    else edge(g,stations,cap,rim,wallN);
  };
  for(const sign of [-1,1]) {
    band(.1,5,1.7,trim,sign);
    band(5.16,1.32,.7,seals,sign);
    band(177,11,3.1,trim,sign);
    band(188.03,1.9,1.7,seals,sign);
    band(415.3,1.46,.6,seals,sign);
    band(416.8,5,1.7,trim,sign);
  }
  add('收敛喷嘴与扩压外壁',jacket,metal('#b0c1cb',.69,.29));
  add('热气环道内壁',liner,metal('#547886',.65,.36));
  add('新风环缝气动面',coldSide,metal('#82a7b9',.58,.36));
  add('热端气动面',hotSide,metal('#adc3c7',.50,.35));
  add('引射器壁厚剖口',lands,metal('#e2eef1',.35,.31));
  add('环形搭接压边',trim,metal('#d7dee1',.78,.23));
  add('扩压段环形接缝',seals,metal('#2e4757',.38,.48));
  const studs=new THREE.InstancedMesh(new THREE.CylinderGeometry(2.65,3.1,1.9,6),
    metal('#8ca4b5',.80,.28),waves);
  const sockets=new THREE.InstancedMesh(new THREE.CylinderGeometry(1.29,1.29,.11,6),
    metal('#324654',.50,.39),waves);
  const mat=new THREE.Matrix4();
  for(let j=0;j<waves;j++) {
    const t=angle(j+.5,waves);
    for(const [mesh,h] of [[studs,.92],[sockets,1.88]] as const) {
      const r=d.maxR+2.8+3.1+h;
      mesh.setMatrixAt(j,mat.makeRotationX(t).setPosition(182.5,r*Math.cos(t),r*Math.sin(t)));
    }
  }
  studs.name='混合筒连接螺钉';sockets.name='内六角紧固孔';
  group.add(studs,sockets);
  return group;
}
