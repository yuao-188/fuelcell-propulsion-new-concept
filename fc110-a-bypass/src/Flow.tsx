import {useEffect,useId,useRef,useState,type CSSProperties} from 'react'
import {palette,stages,type State} from './design'
import {flowRouting} from './routing'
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
// A blind outlet gets a transverse stop, never a moving hot trace.
function Gate({x,y,through,vent,recirculate}:{x:number;y:number;through:boolean;vent:boolean;recirculate:boolean}){
  const ink=vent?inks.bypass:recirculate?inks.hot:'#647a82'
  return <g transform={`translate(${x} ${y})`}>
    <circle r={13} fill="white" stroke={ink} strokeWidth={2}/>
    <path d={through?'M-12 0H12':'M-12 0H0'} stroke={palette.hot} strokeWidth={5}/>
    {(recirculate||vent)&&<path d="M0 0V12" stroke={recirculate?palette.hot:palette.bypass} strokeWidth={5}/>}
    {!through&&<path d="M7 -6V6" stroke="#536775" strokeWidth={3.5} strokeLinecap="round"/>}
    <circle r={3} stroke={ink} strokeWidth={1.5} fill="white"/>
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
function Lobes({mixed}:{mixed:boolean}){
  const color=mixed?palette.mix:palette.cold
  const d=repeat(120).map(i=>{
    const t=Math.PI*i/60,r=14.5+2.7*Math.sin(t*10)
    return (i?'L':'M')+(r*Math.cos(t)).toFixed(2)+' '+(r*Math.sin(t)).toFixed(2)
  }).join('')+'Z'
  return <g>
    <circle r={25} fill="white" stroke={mixed?'#8fb6b4':'#90b8ce'} strokeWidth={1.5}/>
    <circle r={21} fill="#e2f3fb"/>
    <path d={d} fill={mixed?'#ffecd7':'#f9fdff'} stroke={color} strokeWidth={2} strokeLinejoin="round"/>
    <circle r={5.8} fill={color} stroke="white" strokeWidth={2}/>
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
function Stack({i,id,mixed}:{i:number;id:string;mixed:boolean}){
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
    <path d="M-29 0H29" stroke={`url(#${id}-${mixed?'mix':'cold'})`} strokeWidth="7"/>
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

export default function Flow({s,caption}:{s:State;caption:string}){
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
  const pitch=vertical?196:220
  const mixers=stages.map((_,i)=>126+i*pitch)
  const plates=mixers.map(x=>x+(vertical?84:94))
  const junction=plates[0]+(vertical?61:70)
  const hx=plates[3]+(vertical?115:136)
  const jet=hx+(vertical?102:128)
  const W=jet+(vertical?69:81)
  const C=65,Y=208,R=vertical?373:354
  const gatesX=plates.slice(0,3).map(x=>x+junction-plates[0])
  const merge=plates[3]+(vertical?53:67)
  const {gates,bypass,onward,returning,mixed}=flowRouting(s)
  const firstTap=bypass.indexOf(true), open=firstTap>=0
  const turn=24, split=R-turn
  const summary=stages.slice(0,3).map(({name},i)=>{
    const routes=[i===0&&returning&&'回到一级入口',onward[i]&&'送入'+stages[i+1].name,bypass[i]&&'经中心旁通排出'].filter(Boolean)
    return name+'热气'+routes.join('、')+'。'
  }).join('')+
    (open?'旁通热气在四级出口后、液氢换热器前汇合。':'')+
    '末级热气经液氢换热器和固定短喷口排出。'
  const focus=(...steps:number[])=>s.step&&!steps.includes(s.step)?'fc-muted':''
  return <div ref={host} className="fc-gas-flow" data-running={s.playing} style={{'--run':(.77/s.speed)+'s'} as CSSProperties}>
    <svg role="img" aria-label={caption+'。'+summary}
      viewBox={vertical?`0 0 410 ${W}`:`0 0 ${W} 392`}>
      <defs>
        <linearGradient id={id+'-steel'} x2="0" y2="1">
          <stop stopColor="#b1c6ce"/><stop offset=".28" stopColor="#fefefe"/>
          <stop offset=".65" stopColor="#d2e3e6"/><stop offset="1" stopColor="#91a9b2"/>
        </linearGradient>
        <linearGradient id={id+'-plate'} x2="0" y2="1">
          <stop stopColor="#486570"/><stop offset=".42" stopColor="#2a4551"/><stop offset="1" stopColor="#122f3d"/>
        </linearGradient>
        {(['cold','mix'] as const).map(gas=><linearGradient key={gas} id={id+'-'+gas} gradientUnits="userSpaceOnUse" x1="-29" x2="29">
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
              <Stream d={last?`M${mixers[i-1]} ${C}H${x-19}Q${x} ${C} ${x} ${C+19}V${Y}`:`M${x} ${C}V${Y}`} gas="cold" size={8}/>
              {!last&&<circle cx={x} cy={C} r={5.5} fill="white" stroke={palette.cold} strokeWidth={3}/>}
              <Stream d={`M${x} ${Y}H${X-32}`} gas={mixed[i]?'mix':'cold'}/>
            </g>
            {!last&&<g className={i?focus(2):focus(1,2)}><Stream d={`M${X+33} ${Y}H${gatesX[i]}`} gas="hot"/></g>}
            {(last||onward[i])&&<g className={last?focus(3):focus(2)}>
              <Stream d={`M${last?X+33:gatesX[i]} ${Y}H${next-(last?41:22)}`} gas="hot" size={last?9:9-4*gates[i]/100}/>
            </g>}
          </g>
        })}
        {returning&&<g className={focus(1)}>
          <Stream d={`M${junction} ${Y}V${split}`} gas="hot" size={8}/>
          <Stream d={`M${junction} ${split}q0 ${turn} -${turn} ${turn}H${mixers[0]+turn}q-${turn} 0 -${turn} -${turn}V${Y+22}`} gas="hot" size={8}/>
        </g>}
        {/* A continuous downstream run begins at the first active tap.
            Later branches join the run, never feed back into a stack. */}
        <g className={focus(firstTap===0?1:2,2,3)}>
          {open&&<Stream gas="bypass" size={8} d={`M${gatesX[firstTap]} ${firstTap===0&&returning?split:Y}V${split}q0 ${turn} ${turn} ${turn}H${merge-turn}q${turn} 0 ${turn} -${turn}V${Y}`}/>}
          {bypass.map((active,j)=>active&&j>firstTap&&<g key={j} className={focus(2,3)}>
            <Stream gas="bypass" size={8} d={`M${gatesX[j]} ${Y}V${R}`}/>
            <circle cx={gatesX[j]} cy={R} r={4.6} fill="white" stroke={palette.bypass} strokeWidth={3.5}/>
          </g>)}
          {open&&<circle cx={merge} cy={Y} r={6} fill="white" stroke={palette.bypass} strokeWidth={3.5}/>}
          {returning&&bypass[0]&&<circle cx={junction} cy={split} r={4.6} fill="white" stroke={palette.hot} strokeWidth={3}/>}
        </g>
        {gatesX.map((x,j)=><g key={j} className={j?focus(2):focus(1,2)}>
          <Gate x={x} y={Y} through={onward[j]} vent={bypass[j]} recirculate={j===0&&returning}/>
        </g>)}
        <g className={focus(3)}>
          <Stream d={`M${hx+41} ${Y}H${jet-38}M${jet+38} ${Y}H${W-14}`} gas="exhaust"/>
          <g transform={`translate(${hx} ${Y})`}><HeatExchanger id={id}/></g>
          <g transform={`translate(${jet} ${Y})`}><Nozzle id={id}/></g>
        </g>
        {mixers.map((x,i)=><g key={x}>
          <g transform={`translate(${x} ${Y})`} className={i?focus(2):focus(1,2)}><Lobes mixed={mixed[i]}/></g>
          <g transform={`translate(${plates[i]} ${Y})`} className={i===0?focus(1,2):i===3?focus(2,3):focus(2)}><Stack id={id} i={i} mixed={mixed[i]}/></g>
        </g>)}
      </g>
      <g fill={inks.cold} className={focus(1,2)}>
        <text x={vertical?155:48} y={vertical?54:123}>风扇取气</text>
        <text transform={vertical?'translate(30 386) rotate(-90)':'translate(452 35)'}>外侧新风</text>
      </g>
      <text className={focus(1)} x={vertical?332:220} y={vertical?98:383} fill={returning?inks.hot:'#607986'}>{returning?'一级自回流':'一级回流关闭'}</text>
      {stages.map(({name},i)=><g key={name}>
        <text className={i===0?focus(1,2):i===3?focus(2,3):focus(2)}
          x={vertical?309:plates[i]} y={vertical?plates[i]+6:135}>{name}电堆</text>
        <text className={'fc-process '+(i===0?focus(1,2):focus(2))} fill={mixed[i]?inks.mix:inks.cold}
          x={vertical?132:i?mixers[i]:68} y={vertical?mixers[i]-12:264}>{mixed[i]?'波瓣掺混':'仅新风'}</text>
      </g>)}
      {gatesX.map((x,j)=><g key={x} className={'fc-opening '+(j?focus(2,3):focus(1,2))} data-open={gates[j]>0}
          transform={vertical?`translate(308 ${x+32})`:`translate(${x-69} 302)`}>
          <rect x="-52" width="104" y="-16" height="32" rx="8"/>
          <text y={6}>{j?'内收':'外扩'} {gates[j]}%</text>
        </g>)}
      <g className={focus(2,3)}>
        <text transform={vertical?'translate(400 650) rotate(-90)':`translate(${(gatesX[2]+merge)/2} 328)`}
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
