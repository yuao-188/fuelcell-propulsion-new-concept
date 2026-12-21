import {useEffect,useId,useRef,useState,type CSSProperties} from 'react'
import {palette,stages,phases,type State} from './design'
import './flow.css'

type Medium=keyof typeof palette
const repeat=(n:number)=>Array.from({length:n},(_,i)=>i)
const inks={cold:'#116697',hot:'#a94c12',mix:'#0a7369',exhaust:'#67428c',bypass:'#9d3434'}

function Stream({d,gas,size=9}:{d:string;gas:Medium;size?:number}){
  const color=palette[gas]
  // The path starts at the upstream node, so dashes always travel with the stream.
  return <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} stroke={color} strokeOpacity=".12" strokeWidth={size+7}/>
    <path d={d} stroke={color} strokeWidth={size}/>
    <path d={d} stroke="white" strokeWidth={size*.52} className="fc-pulse"/>
  </g>
}
// Gray outlines indicate ducts without a selected bypass path. The valve
// marker tracks mechanical travel only. Line widths are schematic.
function Bypass({d,active}:{d:string;active:boolean}){
  return active?<Stream gas="bypass" d={d} size={8}/>:
    <path d={d} fill="none" stroke="#adbec4" strokeWidth={4} strokeLinecap="round" strokeDasharray="5 8"/>
}
function Gate({x,y,opening,first=false}:{x:number;y:number;opening:number;first?:boolean}){
  const ink=first?inks.hot:opening?inks.bypass:'#647a82'
  return <g transform={`translate(${x} ${y})`}>
    <circle r={13} fill="white" stroke={ink} strokeWidth={2}/>
    <path d={opening===100?'M-12 0H0':'M-12 0H12'} stroke={palette.hot} strokeWidth={5}/>
    {(first||opening>0)&&<path d="M0 0V12" stroke={first?palette.hot:palette.bypass} strokeWidth={5}/>}
    <g transform={first?`translate(7 5) rotate(${180+opening*.9})`:`translate(-5 -5) rotate(${opening*.59})`}>
      <path d="M0 0H13" stroke={ink} strokeWidth={3.5} strokeLinecap="round"/>
      <circle r={2.8} stroke={ink} strokeWidth={1.5} fill="white"/>
    </g>
  </g>
}
function Fan(){
  return <g>
    <circle r={33} fill="#edf9fe" stroke="#abc9d7" strokeWidth={1.6}/>
    <circle r={28} stroke="#5d99b2" fill="white" strokeWidth={1.5}/>
    {repeat(12).map(i=><path key={i} transform={`rotate(${30*i})`} d="M-1 -5 Q9 -14 5 -24 Q1 -25 -5 -24 Q0 -16 -4 -6 Z" fill="#4e8095"/>)}
    <circle r={6} stroke="white" strokeWidth={1.3} fill="#204d65"/>
  </g>
}
function Lobes({gas}:{gas:Medium}){
  const d=repeat(120).map(i=>{
    const t=Math.PI*i/60,r=14.5+2.7*Math.sin(t*10)
    return (i?'L':'M')+(r*Math.cos(t)).toFixed(2)+' '+(r*Math.sin(t)).toFixed(2)
  }).join('')+'Z'
  return <g>
    <circle r={25} fill="white" stroke="#8fb6b4" strokeWidth={1.5}/>
    <circle r={21} fill="#e2f3fb"/>
    <path d={d} fill={gas==='cold'?'#e6eef2':'#ffecd7'} stroke={palette[gas]} strokeWidth={2} strokeLinejoin="round"/>
    <circle r={5.8} fill={palette[gas]} stroke="white" strokeWidth={2}/>
  </g>
}
function HeatExchanger({id}:{id:string}){
  return <g>
    <circle r={43} fill={`url(#${id}-steel)`} stroke="#819ea7" strokeWidth={1.5}/>
    <circle r={36} fill="#e3f3ef" stroke="#719c94" strokeWidth={2}/>
    {repeat(12).map(i=><path key={i} transform={`rotate(${30*i})`} d="M0 -9V-35" stroke="#478879" strokeWidth={2.6}/>)}
    {[14,20,26,32].map(r=><circle key={r} r={r} fill="none" stroke="#478879" strokeWidth={1.55}/>)}
    <circle r={8} stroke="#719c94" strokeWidth={3} fill="white"/>
  </g>
}
function Stack({i,id,gas}:{i:number;id:string;gas:Medium}){
  const st=stages[i],front=st.frontRo*.222,rear=st.ro*.222
  return <g>
    <path d={`M-34 ${-front}L34 ${-rear}V${rear}L-34 ${front}Z`} stroke="#617c89" strokeWidth={1.2} fill={`url(#${id}-plate)`}/>
    {repeat(12).map(k=>{
      const y=(k-5.5)/6
      return <path key={k} d={`M-29 ${y*(front-6)}L29 ${y*(rear-6)}`} stroke="#afc7cc" strokeOpacity={.67} strokeWidth={1.8} strokeLinecap="round"/>
    })}
    {[front,rear].map((h,j)=><g key={j} transform={`scale(${j?1:-1} 1)`}>
      <rect x={29} y={-h-2} width={9} height={h*2+4} rx={2} fill={`url(#${id}-steel)`} stroke="#718e99"/>
      {[-1,1].map(k=><circle key={k} cx={33.5} cy={k*(h-5)} r={1.8} fill="#5b7784"/>)}
    </g>)}
    <path d="M-29 0H29" stroke={`url(#${id}-${gas})`} strokeWidth="7"/>
    <path d="M-29 0H29" stroke="white" strokeWidth={3.3} strokeLinecap="round" className="fc-pulse"/>
  </g>
}
function Nozzle({id}:{id:string}){
  return <g>
    <path d="M-38 -25H-11Q6 -25 20 -17L37 -14V14L20 17Q6 25 -11 25H-38Z" fill={`url(#${id}-steel)`} stroke="#778695" strokeWidth={1.5}/>
    {[-1,1].map(k=><g key={k} transform={`scale(1 ${k})`}>
      <path d="M-36 -14H-12Q7 -14 32 -9" stroke="#778695" strokeWidth={1.4} fill="none"/>
      <path d="M-14 -25V-8M-9 -25V-8" stroke="#839ba8" strokeWidth={1.5}/>
    </g>)}
    <Stream d="M-38 0H38" gas="exhaust" size={8}/>
  </g>
}

export default function Flow({s}:{s:State}){
  const host=useRef<HTMLDivElement>(null)
  const [vertical,orient]=useState(false)
  const id='fc'+useId().replace(/[^\w]/g,'')
  useEffect(()=>{
    const el=host.current!
    const observer=new ResizeObserver(([entry])=>{
      const {width,height}=entry.contentRect
      orient(width<650&&height>width*.92)
    })
    observer.observe(el)
    return ()=>observer.disconnect()
  },[])
  const pitch=vertical?182:220
  const mixers=stages.map((_,i)=>126+i*pitch)
  const plates=mixers.map(x=>x+(vertical?84:94))
  const junction=plates[0]+(vertical?57:70)
  const hx=plates[3]+(vertical?115:136)
  const jet=hx+(vertical?102:128)
  const W=jet+(vertical?69:81)
  const C=65,Y=208,R=vertical?373:354
  const junctions=plates.slice(1,3).map(x=>x+junction-plates[0])
  const [up,down]=junctions,gatesX=[junction,...junctions]
  const merge=plates[3]+(vertical?53:67)
  const [a,b]=s.openings,open=a>0||b>0
  const gates=[s.firstGate,a,b],isClosed=(i:number)=>gates[i]===100
  const inlet:Medium[]=['mix','mix','mix','mix']
  for(let i=0;i<gates.length;i++)if(isClosed(i))inlet[i+1]='cold'
  if(isClosed(0))inlet[0]='hot'
  const branch=(i:number)=>isClosed(i)?'热气全部旁通':gates[i]?'热气分流':'旁通关闭'
  const summary=(isClosed(0)?'一级出口只保留自回流。':'一级热气部分自回流，其余送二级。')+
    `二至三级${branch(1)}，三至四级${branch(2)}。`+
    (open?'旁通热气沿中心管路外侧流动，与四级热气在液氢换热器前汇合。':'')+
    '末级热气经液氢换热器和固定短喷口排出。'
  const focus=(...steps:number[])=>s.step&&!steps.includes(s.step)?'fc-muted':''
  return <div ref={host} className="fc-gas-flow" data-running={s.playing} style={{'--run':(.77/s.speed)+'s'} as CSSProperties}>
    <svg role="img" aria-label={phases[s.step]+'。'+summary}
      viewBox={vertical?`0 0 410 ${W}`:`0 0 ${W} 392`}>
      <defs>
        <linearGradient id={id+'-steel'} x2="0" y2="1">
          <stop stopColor="#b1c6ce"/><stop offset=".28" stopColor="#fefefe"/>
          <stop offset=".65" stopColor="#d2e3e6"/><stop offset="1" stopColor="#91a9b2"/>
        </linearGradient>
        <linearGradient id={id+'-plate'} x2="0" y2="1">
          <stop stopColor="#486570"/><stop offset=".42" stopColor="#2a4551"/><stop offset="1" stopColor="#122f3d"/>
        </linearGradient>
        {(['mix','cold','hot'] as const).map(gas=><linearGradient key={gas} id={id+'-'+gas} gradientUnits="userSpaceOnUse" x1="-29" x2="29">
          <stop stopColor={palette[gas]}/><stop offset="1" stopColor={palette.hot}/>
        </linearGradient>)}
      </defs>
      <g transform={vertical?'matrix(0 1 1 0 0 0)':undefined}>
        <g className={focus(1,2)}>
          <Stream d={`M48 ${C}H${mixers[0]}`} size={12} gas="cold"/>
          <g transform={`translate(48 ${C})`}><Fan/></g>
        </g>
        {mixers.map((x,i)=>{
          const X=plates[i],last=i===3,next=last?hx:mixers[i+1]
          return <g key={x}>
            <g className={i?focus(2):focus(1,2)}>
              {i>0&&!last&&<Stream d={`M${mixers[i-1]} ${C}H${x}`} gas="cold" size={12-i}/>}
              {(i>0||!isClosed(0))&&<Stream d={last?`M${mixers[i-1]} ${C}H${x-19}Q${x} ${C} ${x} ${C+19}V${Y}`:`M${x} ${C}V${Y}`} gas="cold" size={8}/>}
              {!last&&(i>0||!isClosed(0))&&<circle cx={x} cy={C} r={5.5} fill="white" stroke={palette.cold} strokeWidth={3}/>}
              <Stream d={`M${x} ${Y}H${X-32}`} gas={inlet[i]}/>
            </g>
            {!last&&<g className={i?focus(2):focus(1,2)}><Stream d={`M${X+33} ${Y}H${gatesX[i]}`} gas="hot"/></g>}
            <g className={last?focus(3):focus(2)}>
              {isClosed(i)?<path d={`M${gatesX[i]+16} ${Y-8}v16`} stroke="#4a6170" strokeWidth="4" strokeLinecap="round"/>:
                <Stream d={`M${last?X+33:gatesX[i]} ${Y}H${next-(last?41:22)}`} gas="hot"/>}
            </g>
          </g>
        })}
        <g className={focus(1)}>
          <Stream d={`M${junction} ${Y}V${R-25}q0 25 -25 25H${mixers[0]+25}q-25 0 -25 -25V${Y+22}`} gas="hot" size={8}/>
        </g>
        <g className={focus(1,2)}><Gate x={junction} y={Y} opening={s.firstGate} first/></g>
        <g className={focus(2,3)}>
          <Bypass active={a>0} d={`M${up} ${Y}V${R-20}q0 20 20 20H${down}`}/>
          <Bypass active={b>0} d={`M${down} ${Y}V${R}`}/>
          <Bypass active={open} d={`M${down} ${R}H${merge-20}q20 0 20 -20V${Y}`}/>
          {junctions.map((x,j)=><Gate key={x} x={x} y={Y} opening={s.openings[j]}/>)}
          {b>0&&<circle cx={down} cy={R} r={4.6} fill="white" stroke={palette.bypass} strokeWidth={3}/>}
          <circle cx={merge} cy={Y} r={6} fill="white" stroke={open?palette.bypass:'#96afb9'} strokeWidth={3.5}/>
        </g>
        <g className={focus(3)}>
          <Stream d={`M${hx+41} ${Y}H${jet-38}M${jet+38} ${Y}H${W-14}`} gas="exhaust"/>
          <g transform={`translate(${hx} ${Y})`}><HeatExchanger id={id}/></g>
          <g transform={`translate(${jet} ${Y})`}><Nozzle id={id}/></g>
        </g>
        {mixers.map((x,i)=><g key={x}>
          <g transform={`translate(${x} ${Y})`} className={i?focus(2):focus(1,2)}><Lobes gas={inlet[i]}/></g>
          <g transform={`translate(${plates[i]} ${Y})`} className={i===0?focus(1,2):i===3?focus(2,3):focus(2)}><Stack id={id} i={i} gas={inlet[i]}/></g>
        </g>)}
      </g>
      <g fill={inks.cold} className={focus(1,2)}>
        <text x={vertical?155:48} y={vertical?54:123}>风扇取气</text>
        <text transform={vertical?'translate(30 386) rotate(-90)':'translate(452 35)'}>外侧新风</text>
      </g>
      <text className={focus(1)} x={vertical?332:220} y={vertical?98:383} fill={inks.hot}>一级自回流</text>
      {stages.map(({name},i)=><g key={name}>
        <text className={i===0?focus(1,2):i===3?focus(2,3):focus(2)}
          x={vertical?309:plates[i]} y={vertical?plates[i]+6:135}>{name}电堆</text>
        <text className={'fc-process '+(i===0?focus(1,2):focus(2))} fill={inks[inlet[i]]}
          x={vertical?132:i?mixers[i]:68} y={vertical?mixers[i]-12:264}>{inlet[i]==='hot'?'仅回流':inlet[i]==='cold'?'只进新风':'波瓣掺混'}</text>
      </g>)}
      {gatesX.map((x,j)=><g key={x} className={'fc-opening '+(j?focus(2,3):focus(1,2))} data-open={gates[j]>0}
          transform={vertical?`translate(308 ${x+32})`:`translate(${x-69} 302)`}>
          <rect x="-52" width="104" y="-16" height="32" rx="8"/>
          <text y={6}>{j?'旁通':'外扩'} {gates[j]}%</text>
        </g>)}
      <g className={focus(2,3)}>
        <text transform={vertical?'translate(400 630) rotate(-90)':`translate(${(down+merge)/2} 328)`}
          fill={open?inks.bypass:'#607986'}>中心旁通</text>
        <text className="fc-process" x={vertical?309:merge+58} y={vertical?merge+24:282}
          fill={open?inks.bypass:'#607986'}>{open?'换热前汇合':'旁通关闭'}</text>
      </g>
      <g className={focus(3)}>
        <text x={vertical?315:hx} y={vertical?hx+6:135}>液氢换热器</text>
        <text x={vertical?295:jet} y={vertical?jet+6:135}>尾喷口</text>
        <text className="fc-process" x={vertical?154:jet} y={vertical?jet+6:266} fill={inks.exhaust}>排气</text>
      </g>
    </svg>
  </div>
}
