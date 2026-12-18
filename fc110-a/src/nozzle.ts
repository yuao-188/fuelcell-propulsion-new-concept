import * as T from 'three'
import {tooling} from './assembly'
import {nozzleX,fairingX,end,exhaustR} from './design'
type Pt=[number,number]

// Fixed annular contraction starts directly at the exchanger flange.
// The internal fairing leaves room for the separator and both drain unions.
export function createNozzle(half:boolean){
 const root=new T.Group(),{add,steel,deep,trim,core}=tooling(root,half)
 root.name='固定式短收敛喷口'
 const trace=(a:number,b:number,fn:(t:number)=>number,n=44):Pt[]=>Array.from({length:n+1},(_,i)=>[a+(b-a)*i/n,fn(i/n)])
 const x=nozzleX, lip=end-3
 const bore=(t:number)=>exhaustR-(exhaustR-182)*t*t*(2-t)
 const wrap=(t:number)=>bore(t)+6-2*t*t
 add('固定收敛壁',[...trace(x,lip,bore),...trace(x,lip,wrap).reverse()],steel)
 add('喷口止口',[...trace(x,x+4,t=>wrap(4*t/(lip-x)),6),[x+4,exhaustR+7.6],[x+.8,exhaustR+7.6],[x,exhaustR+7]],deep)
 add('排气口卷边',[[lip,182],[end-1.5,181.62],[end-.4,182.08],[end,183.12],[end-.4,184.3],[end-1.5,185.35],[lip,186]],trim)
 const skirt=trace(fairingX,end-4,t=>70-24*t*t*t,34)
 add('尾部中心整流体',[...skirt,[end-2,43.4],[end-.5,40.7],[end,38],[end,0],[end-2.4,0],[end-2.4,37.8],[end-2.9,40],[end-4,42.8],
 ...skirt.slice(0,-1).map(([u,r]):Pt=>[u,r-2.4]).reverse()],core)
 return root
}
