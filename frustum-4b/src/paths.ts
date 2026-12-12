import * as T from 'three'
import {palette,stages,pack,base,pitch,tail,State} from './design'
import {mixerProfile} from './mixer'
type Pt=[number,number]
type Tint=keyof typeof palette
// Section-plane traces are symbolic; speeds are for following branches, not CFD.
export function paths(s:State) {
 const sector=s.lens==='sector',ring=s.lens==='ring'
 const overview=s.mode==='overview'||s.mode==='flow'
 const tracks:{curve:T.CatmullRomCurve3,tint:Tint,weight:number,points:T.Vector3[],path:Path2D,xy:T.Vector3[],dist:number[]}[]=[]
 const add=(p:Pt[],tint:Tint,step:number,weight=1)=>{
   if(s.mode==='flow'&&s.step&&s.step!==step)return
   const curve=new T.CatmullRomCurve3(p.map(([x,y])=>new T.Vector3(x,y,.9)),false,'centripetal')
   tracks.push({curve,tint,weight,points:curve.getPoints(Math.max(24,p.length*5)),path:new Path2D(),xy:[],dist:[]})
 }
 if(overview)for(const k of [-1,1]){
   const end=stages[4].x-100
   if(s.mode==='flow'&&s.step===1)continue
   add([[340,k*534],[base,k*554],[base+340,k*640],[base+687,k*650],[end,k*650]],'cold',2,1)
 }
 for(const [i,q] of stages.entries()){
   if((sector||ring||s.mode==='stack'||s.mode==='ejector')&&s.idx!==i)continue
   if(s.mode==='return'&&i>0)continue
   const focus=s.mode==='stack'
   const step=i===0?1:2
   if(s.mode==='flow'&&s.step===1&&i>0)continue
   const signs=(s.mode==='flow'&&s.step===1)||sector||s.mode==='return'||(s.mode==='ejector'&&!ring)?[1]:[1,-1]
   for(const sign of signs){
    const M=sector||ring?0:q.x
    const part=(points:Pt[],tone:Tint,a=step,w=1)=>add(points.map(([x,y])=>[x+M,sign*y]),tone,a,w)
    const r=q.r,t=q.ro,b=q.ri,x=pack
    if(s.mode==='ejector'&&s.lens==='assembly'){
       part([[-225,t-130],[-146,t-130],[-117,t-130],[-115,r-54],[-102,r-25],[-83,r-20.5],[0,r-20.5]],'hot')
    }
    if(!focus){
      const cold:Pt[]=[],warm:Pt[]=[]
      for(let j=0;j<=10;j++){
        const v=mixerProfile(i,s.cool,10*j)
        cold.push([10*j,(v.outer+v.divider)*.5]);warm.push([10*j,(v.inner+v.divider)*.5])
      }
      if(!sector&&!ring){
        if(i===0)cold.unshift([-240,534],[-130,528],[-50,r+33])
        else cold.unshift([-100,650],[-62,622],[-42,r+64],[-21,r+30])
      }
      cold.push([127,r+5],[164,r]);warm.push([127,r-3],[164,r])
      part(cold,'cold');part(warm,'hot')
      part([[164,r],[200,r],[315,r],[422,r]],'mix')
      if(sector||ring)continue
      part([[422,r],[442,r+15],[471,r+59],[490,r+76],[590,t+41],[622,t+35],[x+146,t-2],[x+146,t-120]],'mix')
    }else part([[x+146,t+68],[x+146,t-120]],'mix')
    for(const side of [-1,1]){
      const f=x+146,exit=side<0?x+29:x+263
      const hotY=t-120
      part([[f,hotY],[f+side*39,hotY],[f+side*62,hotY]],'mix')
      part([[f+side*62,hotY],[f+side*86,hotY],[exit,hotY]],'hot')
      if(focus){part([[exit,hotY],[exit,b+6]],'hot');continue}
      if(side<0&&i===0){
        const p:Pt[]=[[exit,hotY],[x,r-92.5],[x-100,r-92.5],[100,r-92.5],[0,r-92.5]]
        for(let k=1;k<=24;k++)p.push([-36*Math.sin(k*Math.PI/24),r-56.5-36*Math.cos(k*Math.PI/24)])
        part(p,'hot',1)
      }else if(side>0&&i<4){
        part([[exit,hotY],[exit,t-86],[exit+3,t-62],[x+292,t-45.5],[pitch,r-10.5]],'hot',s.mode==='return'||s.mode==='flow'&&s.step===1?1:2)
      }
      if(i>0&&(side<0||i===4||(i===3&&s.cool))){
       const bx=side<0?exit:i===3?x+284:exit
       part([[exit,hotY],[bx,b+60],[bx,b-6],[bx+9,207],[bx+34,191],[bx+64,191]],'exhaust',3,i===3&&side>0?.75:1)
      }
    }
   }
 }
 if(s.mode==='overview'||s.mode==='flow')for(const m of [-1,1])add([[base+pitch+pack+93,m*191],[tail+55,m*191],[tail+272,m*191]],'exhaust',3,1.24)
 const tmp=new T.Vector3()
 let refs:{x:number,y:number}[]=[]
 const back=s.mode==='return'||s.mode==='flow'&&s.step===1
 function project(camera:T.Camera,w:number,h:number){
   camera.updateMatrixWorld()
   const r=stages[s.idx].r
   const markers=sector?[[0,r+66],[100,r+66],[190,r+66],[422,r+66]]:back?
      [[base+240,r-92.5],[base+312,r],[base-70,500],[base+593,540]]:[]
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
     if(sector && refs[3].x-refs[0].x>w*.65){
       const y=Math.min(...refs.map(v=>v.y))
       if(y>95&&y<h-80){
         ctx.lineWidth=1;ctx.strokeStyle='#75979d';ctx.fillStyle='#244b52'
         for(let i=0;i<4;i++){
            const x=refs[i].x
            ctx.beginPath();ctx.moveTo(x,y-5);ctx.lineTo(x,y+5);ctx.stroke()
            if(i>0){
               ctx.beginPath();ctx.moveTo(refs[i-1].x,y);ctx.lineTo(x,y);ctx.stroke()
               const title=['','收敛 100 mm','混合 90 mm','扩压 232 mm'][i]
               ctx.fillText(title,(x+refs[i-1].x)/2,y-18)
            }
         }
       }
     }else if(back && refs[3].x-refs[2].x>w*.50){
       for(const [i,{x,y}] of refs.entries()){
          const text=['热气折返 · 60 ℃','掺混 · 23.7 ℃','新风 · −12.6 ℃','中间布气'][i],c=[palette.hot,palette.mix,palette.cold,palette.mix][i]
          const wide=ctx.measureText(text).width+18,top=i===0?y+53:i===3?y-72:y-58
          if(i===3 && (y-top<55||Math.abs(x-refs[1].x)<155))continue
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
     const color=palette[tr.tint],baseWidth=sector?2.7:overview?1.9:2.65
     ctx.lineWidth=baseWidth*tr.weight+1.35;ctx.strokeStyle='rgba(250,255,255,.64)';ctx.stroke(tr.path)
     ctx.strokeStyle=color;ctx.lineWidth=baseWidth*tr.weight;ctx.stroke(tr.path)
     const n=Math.max(1,Math.round(L/(overview?86:95)))
     let at=1
     const size=Math.min(L*.40,overview?8.4:11)
     if(L<(overview?25:15))continue
     for(let j=0;j<n;j++){
       const pos=(j+(time*(overview?43:66)*n/L+.51)%1)*L/n
       while(at<tr.xy.length-1&&tr.dist[at]<pos)at++
       const a=tr.xy[at-1],b=tr.xy[at],mix=(pos-tr.dist[at-1])/Math.max(1e-5,tr.dist[at]-tr.dist[at-1])
       ctx.save();ctx.translate(a.x+(b.x-a.x)*mix,a.y+(b.y-a.y)*mix)
       ctx.rotate(Math.atan2(b.y-a.y,b.x-a.x))
       ctx.beginPath();ctx.moveTo(-size*.46,-size*.46);ctx.lineTo(size*.64,0);ctx.lineTo(-size*.46,size*.46);ctx.lineTo(-size*.21,0);ctx.closePath()
       ctx.strokeStyle='#fff9';ctx.lineWidth=1.25;ctx.stroke();ctx.fillStyle=color;ctx.fill();ctx.restore()
     }
   }
 }
 return {project,update}
}

