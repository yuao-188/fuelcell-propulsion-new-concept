import * as T from 'three'
import {palette,stages,pack,span,State} from './design'
import {mixerProfile} from './mixer'
type Pt=[number,number]
type Tint=keyof typeof palette
// Section-plane traces are symbolic; speeds are for following branches, not CFD.
export function paths(s:State) {
 const sector=s.lens==='sector',ring=s.lens==='ring',ej=s.mode==='ejector',back=s.mode==='return'
 const overview=s.mode==='overview'||s.mode==='flow'
 const tracks:{curve:T.CatmullRomCurve3,tint:Tint,weight:number,points:T.Vector3[],path:Path2D,xy:T.Vector3[],dist:number[]}[]=[]
 const add=(p:Pt[],tint:Tint,step:number,weight=1,theta=0)=>{
   if((s.mode==='flow'||back)&&s.step&&s.step!==step&&!(step===5&&(s.step===4||s.step===1)))return
   const curve=new T.CatmullRomCurve3(p.map(([x,y])=>{
     const w=tint==='hot'&&Math.abs(y)>60&&Math.abs(y)<97&&x<764&&x>706
       ? -Math.PI/16*T.MathUtils.smoothstep(x,706,719)*(1-T.MathUtils.smoothstep(x,740,764)):theta
     return new T.Vector3(x,y*Math.cos(w),y*Math.sin(w)+.9)
   }),false,'centripetal')
   tracks.push({curve,tint,weight,points:curve.getPoints(Math.max(24,p.length*5)),path:new Path2D(),xy:[],dist:[]})
 }
 const focus=back||ej||s.mode==='flow'&&s.step>0
 if(s.lens==='lobes'){
   // Interleaved streamlines follow the positive and negative lobes, then merge.
   for(let j=0;j<6;j++){
     const t=(j-2.5)*Math.PI/24,cold=j%2===1,jet:Pt[]=[],blended:Pt[]=[]
     for(let x=22;x<=70;x++){
       const v=mixerProfile(s.idx,true,x,t),mean=(v.inner+v.outer)*.5
       const y=cold?(v.outer+v.divider)/2:(v.inner+v.divider)/2
       const r=T.MathUtils.lerp(y,mean,T.MathUtils.smoothstep(x,40,60))
       if(x<=52)jet.push([x,r])
       if(x>=52)blended.push([x,r])
     }
     add(jet,cold?'cold':'hot',0,1,t);add(blended,'mix',0,1,t)
   }
 }else for(const sign of (focus?[1]:[1,-1])){
   const put=(points:Pt[],t:Tint,step:number,w=1)=>add(points.map(([x,y])=>[x,sign*y]),t,step,w)
   if(overview&&!s.step)for(const y of [383,537])put([[390,y],[620,y],[1950,y],[2250,y]],'thrust',0,.84)
   for(const [i,q] of stages.entries()){
     if(ej&&i!==s.idx)continue
     const M=sector||ring?0:q.x-pack, r=q.r, step=i===0?1:2
     const cold:Pt[]=[],hot:Pt[]=[],mix:Pt[]=[]
     for(let a=0;a<=40;a+=2){
       const v=mixerProfile(i,true,a)
       cold.push([M+a,(v.outer+v.divider)/2])
       const edge=(v.inner+v.divider)/2
       hot.push([M+a,i&&!ring&&!sector&&a<12?T.MathUtils.lerp(stages[i-1].ri+48,edge,a/12):edge])
     }
     if(!sector&&!ring){
       if(!i)cold.unshift([455,246],[527,213],[576,189],[609,182],[667,186],[712,195])
       else cold.unshift([M-102,r+82],[M-73,r+57],[M-45,r+39],[M-36,r+36],[M-20,r+33])
     }
     cold.push([M+56,r]);hot.push([M+56,r])
     put(cold,'cold',step);put(hot,'hot',i===1&&s.step===1?1:step)
     for(let a=56;a<=160;a+=2){
       const v=mixerProfile(i,true,a)
       mix.push([M+a,(v.outer+v.inner)/2])
     }
     put(mix,'mix',step)
     if(sector||ring)continue
     const h=q.ri+60, end=q.x+span
     put([[q.x,h],[q.x+40,h-6]],'mix',step)
     put([[q.x+40,h-6],[end,h-12]],'hot',step)
     if(i>0){
       const rail=[0,78,85,93,102][i]
       put([[end,h-12],[end+9,h-16],[end+11,h-30],[end+10,q.ri-6],[end+16,rail+3],[end+35,rail]],'exhaust',3)
     }
   }
   if(!ej){
     const turn:Pt[]=[]
     for(let k=0;k<=32;k++)turn.push([740-43.5*Math.sin(k*Math.PI/32),108.5-43.5*Math.cos(k*Math.PI/32)])
     put([[980,140],[988,132],[990,103],[990,79],[981,70],[954,70],[912,72],[820,74],[765,74],[740,65]],'hot',1)
     put(turn,'hot',5)
     put([[1255,78],[1485,84],[1725,92],[1975,102],[2010,104]],'exhaust',3)
     put([[2010,104],[2048,106],[2095,80],[2150,63],[2220,63]],'exhaust',3)
     const mouth=59+(s.radius+sign*s.offset-59)*.5
     put([[1975,102],[1979,89],[1982,mouth+3],[1993,mouth],[2005,(mouth+69)*.5],[2026,70],[2036,65],[2036,54],[2026,49],[1990,49],[820,49],[755,49],[725,53],[709.24,77.74]],'long',4)
   }
 }
 const tmp=new T.Vector3()
 let refs:{x:number,y:number}[]=[]
 function project(camera:T.Camera,w:number,h:number){
   camera.updateMatrixWorld()
   const r=stages[s.idx].r
   const markers=sector?[[0,r+61],[40,r+61],[80,r+61],[130,r+61],[160,r+61]]:
     [[833,74],[1320,49],[1240,81],[2010,102],[714,145]]
    refs=markers.map(([x,y])=>{tmp.set(x,y,0).project(camera);return {x:(1+tmp.x)*w/2,y:(1-tmp.y)*h/2}})
   for(const tr of tracks){
    tr.xy=tr.points.map(p=>{tmp.copy(p).project(camera);return new T.Vector3((1+tmp.x)*w/2,(1-tmp.y)*h/2,0)})
    tr.path=new Path2D();tr.dist=[0]
    tr.xy.forEach((p,i)=>{if(i){tr.path.lineTo(p.x,p.y);tr.dist.push(tr.dist[i-1]+p.distanceTo(tr.xy[i-1]))}else tr.path.moveTo(p.x,p.y)})
   }
 }
 function update(ctx:CanvasRenderingContext2D,time:number,w:number,h:number){
   ctx.clearRect(0,0,w,h)
   if((sector||back)&&w>590){
     ctx.save();ctx.font='600 13px "Segoe UI","Microsoft YaHei",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle'
     if(sector && refs[4].x-refs[0].x>w*.46){
       const y=Math.min(...refs.map(v=>v.y))
       if(y>82&&y<h-80){
         ctx.lineWidth=1;ctx.strokeStyle='#75979d';ctx.fillStyle='#244b52'
         for(let i=0;i<5;i++){
            const x=refs[i].x
            ctx.beginPath();ctx.moveTo(x,y-5);ctx.lineTo(x,y+5);ctx.stroke()
            if(i>0){
               ctx.beginPath();ctx.moveTo(refs[i-1].x,y);ctx.lineTo(x,y);ctx.stroke()
               const title=['','收敛 40','混合 40','扩压 50','布气 30'][i]
               ctx.fillText(title,(x+refs[i-1].x)/2,y-18)
            }
         }
       }
     }else if(back && refs[3].x-refs[2].x>w*.28){
       for(const [i,{x,y}] of refs.entries()){
          const text=['短回流','尾端长回流','中央汇流','尾端取气','一级吸气腔'][i],c=[palette.hot,palette.long,palette.exhaust,palette.long,palette.hot][i]
          const wide=ctx.measureText(text).width+18,top=i<=1?y+95:y-120
          if(s.step===1&&i>0&&i!==4||s.step===4&&(i===0||i===2))continue
          if(x<wide/2+6||x>w-wide/2-6||top<80||top>h-85)continue
          ctx.lineWidth=1.3;ctx.strokeStyle=c;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,top);ctx.stroke()
          ctx.beginPath();ctx.roundRect(x-wide/2,top-14,wide,28,6);ctx.fillStyle='#ffffffef';ctx.fill();ctx.stroke()
          ctx.fillStyle=c;ctx.fillText(text,x,top)
       }
     }
     ctx.restore()
   }
   ctx.lineCap='round';ctx.lineJoin='round'
   for(const tr of tracks){
     const L=tr.dist.at(-1)!
     if(L<2)continue
     const color=palette[tr.tint],baseWidth=s.lens==='lobes'?3.1:sector?2.7:overview?1.9:2.65
     ctx.lineWidth=baseWidth*tr.weight+1.35;ctx.strokeStyle='rgba(250,255,255,.64)';ctx.stroke(tr.path)
     ctx.strokeStyle=color;ctx.lineWidth=baseWidth*tr.weight;ctx.stroke(tr.path)
     const n=Math.max(1,Math.round(L/(overview?67:80)))
     let at=1
     const size=Math.min(L*.40,overview?8.4:11)
     if(L<(overview?21:15))continue
     for(let j=0;j<n;j++){
       const pos=(j+(time*(overview?43:66)*n/L+.51)%1)*L/n
       while(at<tr.xy.length-1&&tr.dist[at]<pos)at++
       const a=tr.xy[at-1],b=tr.xy[at],mix=(pos-tr.dist[at-1])/Math.max(1e-5,tr.dist[at]-tr.dist[at-1])
       const x=a.x+(b.x-a.x)*mix,y=a.y+(b.y-a.y)*mix
       ctx.beginPath();ctx.arc(x,y,Math.min(size*.36,baseWidth*1.24),0,Math.PI*2)
       ctx.fillStyle='#fff';ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=1.55;ctx.stroke()
     }
   }
 }
 return {project,update}
}
