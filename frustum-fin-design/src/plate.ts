import * as THREE from 'three';
import type { StackStage } from './stacks';

export type PlateFace = 'closed'|'exterior'|'cut'|'reverseCut';
type MaterialKey = 'graphite'|'plate'|'membrane'|'gasket'|'fin'|'guide'|'retainer';
type XY = [number, number];
export type PlatePart = {label:string; material:MaterialKey; geometry:THREE.BufferGeometry; moving:boolean};
export const FIN_WIDTH_FRACTION = .4;
export const FIN_REAR_FRACTION = .87;
export const FIN_STROKE = 40;
export const FIN_INNER_OVERHANG = 4;
const PLATE_BACK = .31;
const FIN_INNER_FACE = .24;
const FIN_OUTER_FACE = .68;
const TAU = 2 * Math.PI;

// The back of a circumferential plate is a radial plane rotated slightly
// from its mid-plane. A rigid blade must translate parallel to its own guides.
export function finSlideSlope(s:StackStage) {
  return Math.tan(TAU / s.count * PLATE_BACK);
}

export function createPlateMaterials() {
  const make = (name:string,color:string,metalness:number,roughness:number,finish:string) => {
    const m = new THREE.MeshStandardMaterial({color,metalness,roughness});
    m.name=name; m.userData.finish=finish; m.vertexColors=finish==='graphite';
    return m;
  };
  return {
    graphite:make('石墨复合板','#303d42',.23,.52,'graphite'),
    plate:make('双极板石墨流场面','#414e53',.22,.49,'graphite'),
    membrane:make('膜电极','#458781',.07,.68,'membrane'),
    gasket:make('周边密封垫','#282d32',.03,.81,'gasket'),
    fin:make('活动导热翅片','#bd7746',.74,.35,'copper-fin'),
    guide:make('导槽压边','#a8b7bd',.72,.33,'guide'),
    retainer:make('导槽固定座','#6e7c80',.58,.41,'brushed-metal'),
  };
}
function rect(x0:number,y0:number,x1:number,y1:number):XY[] {return [[x0,y0],[x1,y0],[x1,y1],[x0,y1]];}
function roundedRect(x0:number,y0:number,x1:number,y1:number,r:number,n=3):XY[] {
  const out:XY[]=[];
  for(const [x,y,start] of [[x1-r,y0+r,-90],[x1-r,y1-r,0],[x0+r,y1-r,90],[x0+r,y0+r,180]]){
    for(let i=0;i<=n;i++) {
      const a=(start+90*i/n)*Math.PI/180;
      out.push([x+r*Math.cos(a),y+r*Math.sin(a)]);
    }
  }
  return out;
}

function dimensions(s:StackStage){
  const L=s.length,H=s.outerFront-s.innerFront,mid=(s.outerRear+s.innerRear+s.outerFront+s.innerFront)/4;
  const f=s.finFront-s.front,r=s.finRear-s.front;
  const radius=(u:number,y:number)=>s.innerFront+(s.innerRear-s.innerFront)*u/L+y;
  const point=(u:number,y:number,z:number)=>new THREE.Vector3(u-L/2,radius(u,y)-mid,
    radius(u,y)*Math.tan(TAU/s.count*z));
  // Exterior hardware uses constant physical thickness, measured from the
  // plate back; plate layers themselves follow their angular pitch.
  const outside=(u:number,y:number,offset:number)=>new THREE.Vector3(
    u-L/2,radius(u,y)-mid,radius(u,y)*finSlideSlope(s)+offset);
  return {L,H,f,r,point,outside};
}

export function plateAnchors(s:StackStage){
  const {L,H,f,r,point,outside}=dimensions(s);
  return [
    {text:'双极板流道',point:point(.19*L,.55*H,-.142)},
    {text:'进出口通孔',point:point(.065*L,.228*H,-.16)},
    {text:'膜电极',point:point(.345*L,.45*H,.026)},
    {text:'外侧固定导轨',point:outside(f-.65,.72*H,1.04)},
    {text:'活动翅片',point:outside((f+r)/2,.82*H,FIN_OUTER_FACE),moving:true},
  ];
}

/** Repeated cell in local millimetres, viewed from its membrane normal (+Z).
 * The section trims the cover and membrane at different stations and exposes
 * the underlying mating face. Its channels are cavities above a solid floor.
 */
export function makePlateParts(s:StackStage,view:PlateFace):PlatePart[]{
  const {L,H,f,r,point,outside}=dimensions(s);
  const exterior=view==='exterior';
  const full=roundedRect(0,0,L,H,2.2,exterior?2:3);
  const cutSign=view==='cut'?1:view==='reverseCut'?-1:0;
  const parts:PlatePart[]=[];
  type Cut = number|undefined;
  type Surface = {low?:boolean;high?:boolean;sides?:boolean;lowTone?:number;highTone?:number;wallTone?:number};
  const edgesOnly:Surface={low:false,high:false};
  // A half-space in the developed plate plane; all interfaces share the same
  // diagonal. Triangulated prisms get a material cross-section at that plane.
  const sideValue=(v:XY,limit:number)=>limit-v[0]/L-.12*v[1]/H;
  const intersect=(a:XY,b:XY,da:number,db:number):XY=>{
    const t=da/(da-db);return [a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])];
  };
  const part=(label:string,material:MaterialKey,moving=false,toLocal=point)=>{
    const vertices:number[]=[], shades:number[]=[];
    const tint=material==='graphite'||material==='plate';
    function emit(a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3,tone=1){
      vertices.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);
      if(tint)for(let i=0;i<9;i++)shades.push(tone);
    }
    function prism(rim:XY[], holes:XY[][], z0:number,z1:number,cut?:Cut,surface:Surface={}){
      // Positive outer and negative inner winding put the outside on the
      // right of each oriented outline in the x/y plane.
      const area=(ring:XY[])=>THREE.ShapeUtils.area(ring.map(q=>new THREE.Vector2(...q)));
      const orient=(ring:XY[],positive:boolean)=> (area(ring)>0)===positive ? ring : [...ring].reverse();
      const rings=[orient(rim,true),...holes.map(h=>orient(h,false))];
      const vs=rings.flat();
      const [outline,...bores]=rings.map(path=>path.map(q=>new THREE.Vector2(...q)));
      const triangles=surface.low===false&&surface.high===false&&cut===undefined?[]:
        THREE.ShapeUtils.triangulateShape(outline,bores);
      const lift=(q:XY,z:number)=>toLocal(q[0],q[1],z);
      function wall(a:XY,b:XY){
        const A=lift(a,z0),B=lift(b,z0),C=lift(b,z1),D=lift(a,z1);
        emit(A,B,C,surface.wallTone);emit(A,C,D,surface.wallTone);
      }
      for(const ids of triangles){
        const corners=ids.map(i=>vs[i]);
        let face=corners;
        if(cut!==undefined){
          face=[];
          for(let i=0;i<3;i++){
            const a=corners[i],b=corners[(i+1)%3],da=sideValue(a,cut),db=sideValue(b,cut);
            if(da<=0)face.push(a);
            if((da<0&&db>0)||(da>0&&db<0))face.push(intersect(a,b,da,db));
          }
          if(face.length<3) continue;
          for(let i=0;i<face.length;i++){
            const a=face[i],b=face[(i+1)%face.length];
            if(Math.abs(sideValue(a,cut))<1e-8&&Math.abs(sideValue(b,cut))<1e-8)wall(a,b);
          }
        }
        for(let i=1;i+1<face.length;i++){
          if(surface.high!==false)emit(lift(face[0],z1),lift(face[i],z1),lift(face[i+1],z1),surface.highTone);
          if(surface.low!==false)emit(lift(face[i+1],z0),lift(face[i],z0),lift(face[0],z0),surface.lowTone);
        }
      }
      if(surface.sides===false)return;
      for(const ring of rings)for(let i=0;i<ring.length;i++){
        let a=ring[i],b=ring[(i+1)%ring.length];
        if(cut!==undefined){
          const da=sideValue(a,cut),db=sideValue(b,cut);
          if(da>0&&db>0)continue;
          if(da>0)a=intersect(a,b,da,db);else if(db>0)b=intersect(a,b,da,db);
        }
        wall(a,b);
      }
    }
    function finish(){
      if(!vertices.length)return;
      const geometry=new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
      if(tint)geometry.setAttribute('color',new THREE.Float32BufferAttribute(shades,3));
      geometry.computeVertexNormals();geometry.computeBoundingSphere();
      parts.push({label,material,geometry,moving});
    }
    return {prism,finish};
  };

  // The passages face the membrane and share a pair of collector grooves.
  // The exterior slider leaves both flow fields and their seals uninterrupted.
  const A=.132*L,B=.868*L;
  const lower=.105*H,high=.91*H,lowCrest=.87*H;
  const crest:XY[]=[[A,high],[.30*L,high],[.36*L,.90*H],[.44*L,.855*H],
    [.50*L,.845*H],[.57*L,.845*H],[.64*L,lowCrest],[B,lowCrest]];
  const portX=[.065*L,.935*L],portY=[.228*H,.365*H];
  const portHalfX=.025*L,portHalfY=2.9;
  const port=(x:number,y:number)=>roundedRect(x-portHalfX,y-portHalfY,x+portHalfX,y+portHalfY,2.1,exterior?2:3);
  const ports=portX.flatMap(x=>portY.map(y=>port(x,y)));
  for(const sign of [-1,1]){
    const showCut=sign===cutSign ? .45 : undefined;
    const plate=part(sign<0?'阴极双极板与内侧平行流道':'阳极双极板与内侧平行流道',
      sign<0?'plate':'graphite');
    const pass=sign<0?0:1,y=portY[pass];
    function layer(outer:XY[],holes:XY[][],a:number,b:number,surface:Surface={}){
      plate.prism(outer,holes,Math.min(sign*a,sign*b),Math.max(sign*a,sign*b),showCut,surface);
    }
    const floorShade:Surface=sign<0?{highTone:.50}:{lowTone:.50};
    layer(full,ports,.142,PLATE_BACK,exterior?{low:sign<0,high:sign>0}:floorShade);
    const l=portX[0]-portHalfX-1.3,rt=portX[1]+portHalfX+1.3,hh=portHalfY+1.35;
    const recess:XY[]=[[A,lower],[B,lower],[B,y-hh],[rt-2,y-hh],[rt,y-hh+2],
      [rt,y+hh-2],[rt-2,y+hh],[B,y+hh],...crest.slice().reverse(),
      [A,y+hh],[l+2,y+hh],[l,y+hh-2],[l,y-hh+2],[l+2,y-hh],[A,y-hh]];
    const inactive=portX.map(x=>port(x,portY[1-pass]));
    layer(full,[recess,...inactive],.026,.142,exterior?edgesOnly:{wallTone:.74});
    if(exterior){plate.finish();continue;}
    const xStart=A+4.8,xEnd=B-4.8;
    const guide:XY[]=[[xStart,high],...crest.slice(1,-1),[xEnd,lowCrest]];
    const fraction=(v:number,p:number)=>lower+(v-lower)*p;
    for(let i=1;i<9;i++){
      const bandLo=(i-.31)/9,bandHi=(i+.31)/9;
      const endV=fraction(lowCrest,i/9),leftV=fraction(high,i/9);
      const leftH=(high-lower)*.31/9,rightH=(lowCrest-lower)*.31/9;
      const land:XY[]=[[xStart-1.2,leftV],[xStart,leftV-leftH],
        ...guide.slice(1,-1).map(([x,v]):XY=>[x,fraction(v,bandLo)]),
        [xEnd,endV-rightH],[xEnd+1.2,endV],[xEnd,endV+rightH],
        ...guide.slice(1,-1).reverse().map(([x,v]):XY=>[x,fraction(v,bandHi)]),
        [xStart,leftV+leftH]];
      layer(land,[],.026,.142,sign<0?{highTone:1.13,wallTone:.69}:{lowTone:1.13,wallTone:.69});
    }
    plate.finish();
  }
  // The membrane and gasket meet edge-to-edge at the same contact level.
  // The membrane covers both distributors and all active lands. Each lateral
  // spur stays open below its gasket bridge and feeds only its own flow face.
  const membrane=part('膜电极','membrane'),gasket=part('周边密封垫','gasket');
  const window:XY[]=[[A-1.6,lower-2],[B+1.6,lower-2],[B+1.6,lowCrest+1.4],
    ...crest.slice(1,-1).reverse().map(([x,y]):XY=>[x,y+1.4]),[A-1.6,high+1.4]];
  const midCut=cutSign===0?undefined:.32;
  const sealCut=cutSign===0?undefined:.33;
  if(!exterior)membrane.prism(window,[],-.026,.026,midCut);
  gasket.prism(full,exterior?ports:[...ports,window],-.026,.026,sealCut,exterior?edgesOnly:{});
  membrane.finish();gasket.finish();
  const fin=part('极板外侧活动翅片','fin',true,outside);
  const rail=part('外侧固定导轨','guide',false,outside);
  const seat=part('外侧导热底座与行程挡块','retainer',false,outside);
  const bottom=-FIN_INNER_OVERHANG;
  fin.prism([[f,bottom+1.5],[f+1.6,bottom],[r-1.6,bottom],[r,bottom+1.5],
    [r,H-2.1],[r-1.7,H],[f+1.7,H],[f,H-2.1]],[],FIN_INNER_FACE,FIN_OUTER_FACE);
  seat.prism(rect(f-1.5,2,r+1.5,H-2),[],0,FIN_INNER_FACE);
  const lugY=.21*H, lugHeight=2;
  for(const [edge,inward] of [[f,1],[r,-1]]){
    const strip=(u0:number,u1:number,y0:number,y1:number)=>{
      const x0=edge+u0*inward,x1=edge+u1*inward;
      return rect(Math.min(x0,x1),y0,Math.max(x0,x1),y1);
    };
    // The channel is open at both radial ends. Its web bolts against the
    // plate back; the overhanging lip captures the sliding blade edge.
    rail.prism(strip(-2.4,-1.5,1.6,H-1.6),[],0,.76);
    rail.prism(strip(-2.4,1.8,1.6,H-1.6),[],.76,1.04);
    fin.prism(strip(-1.15,0,lugY,lugY+lugHeight),[],.33,.56);
    for(const y of [lugY-1.25,lugY+lugHeight+FIN_STROKE])
      seat.prism(strip(-1.5,-.10,y,y+1.25),[],FIN_INNER_FACE,.75);
  }
  rail.finish();seat.finish();fin.finish();
  return parts;
}
