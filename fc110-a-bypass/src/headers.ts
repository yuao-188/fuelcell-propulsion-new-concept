import {stages} from './design'
import {railsFor,rad} from './penetrations'

export const nozzleR=2.12
export const keyDepth=.36, socketR=nozzleR+.33, socketLipR=socketR+.32
export function headersFor(i:number) {
 const {ri,ro,span}=stages[i], low=i===0?3.4:4.2, high=ro-ri-low
 return [
   {x:14,h:high,r:2.35,color:'#127ac2',name:'阴极进气'},
   {x:14,h:low,r:2.35,color:'#c77a23',name:'阳极尾气'},
   {x:span-14,h:high,r:2.35,color:'#16965a',name:'气氢供给'},
   {x:span-14,h:low,r:2.35,color:'#1c97a2',name:'阴极排气'}
 ]
}
export const headers=headersFor(0)

// The assembled annulus has four dry inserts instead of boring through a live
// cooling slot. Allocate the specified integer population by angular extent.
// The cut passes through the centre of a channel at both meridians. Fractional
// end cells on opposite halves recombine into exactly two complete cells.
export function sectors(i:number) {
 const {innerAt,n}=stages[i]
 // Distribute the same 5% of the circumference between four keys. The
 // smaller bore at each aft tap needs a wider angle for its round socket.
 const taps=railsFor(i)
 const widths=taps.map(({dx})=>Math.asin((socketLipR+.05)/(innerAt(dx+socketLipR)+keyDepth)))
 const spare=(Math.PI*.05-widths.reduce((sum,w)=>sum+w,0))/taps.length
 if(spare<0)throw Error('FC110 backing insert too narrow')
 const lands=taps.map(({theta,dx},j)=>{
   const half=widths[j]+spare
   return {a:theta*rad-half,b:theta*rad+half,tap:dx}
 }).sort((a,b)=>a.a-b.a)
 const runs=[...lands.map(({a},k)=>[k?lands[k-1].b:0,a]),[lands[3].b,Math.PI],[Math.PI,2*Math.PI]]
 const nominal=2*Math.PI*.95/n
 let sum=0,allocated=0
 const cells:{a:number,b:number,u:number,v:number}[]=[]
 for(const [a,b] of runs){
   const first=a===0||a===Math.PI,last=b>=Math.PI
   const fraction=(Number(first)+Number(last))*.5
   sum+=(b-a)/nominal-fraction
   const whole=Math.round(sum)-allocated
   allocated+=whole
   const width=(b-a)/(whole+fraction)
   let end=a
   if(first){end=a+.5*width;cells.push({a,b:end,u:.5,v:1})}
   for(let j=0;j<whole;j++){
     const from=end
     end+=width
     cells.push({a:from,b:end,u:0,v:1})
   }
   if(last) cells.push({a:end,b,u:0,v:.5})
 }
 if(allocated!==n-2)throw Error('FC110 cell accounting')
 return {cells,lands}
}
