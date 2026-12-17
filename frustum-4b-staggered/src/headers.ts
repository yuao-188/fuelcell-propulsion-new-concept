import {rails,rad} from './penetrations'
// One coordinate convention for both faces, the service inserts and the annular stack.
// h is measured from the tapered inner edge, not from the engine axis.
export const headers=[
 {x:10,h:116.5,r:2.35,color:'#127ac2',name:'阴极进气'},
 {x:10,h:3.5,r:2.35,color:'#c77a23',name:'阳极尾气'},
 {x:70,h:116.5,r:2.35,color:'#16965a',name:'气氢供给'},
 {x:70,h:3.5,r:2.35,color:'#1c97a2',name:'阴极排气'}
]
export const nozzleR=2.12
export const sockets=rails.map((t,k)=>({x:t.dx,a:t.theta,h:nozzleR+.32,outer:headers[k].h>60}))
// Reserve two slim sealed service sectors for radial feeds. No channel in an
// active cell is drilled through. The other half keeps its regular pitch.
export function sectors(ri:number,n:number){
 const inserts=sockets.filter(p=>p.outer).sort((a,b)=>a.a-b.a)
 const hw=Math.asin(3.16/(ri-12))
 const stops=[0,...inserts.flatMap(p=>[p.a*rad-hw,p.a*rad+hw]),Math.PI]
 const pitch=(Math.PI-4*hw)/(n/2)
 const cells:[number,number][]=[],lands:[number,number][]=[]
 for(let j=0;j<stops.length-1;j++){
    const a=stops[j],b=stops[j+1]
    if(j%2){lands.push([a,b]);continue}
    const count=j===4?n/2-cells.length:Math.round((b-a)/pitch)
    for(let k=0;k<count;k++)cells.push([a+k*(b-a)/count,a+(k+1)*(b-a)/count])
 }
 for(let k=n/2;k<n;k++)cells.push([k*2*Math.PI/n,(k+1)*2*Math.PI/n])
 return {cells,lands}
}
