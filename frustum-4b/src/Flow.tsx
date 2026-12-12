import { useEffect, useId, useRef } from 'react'
import { labels, operating, palette, type State } from './design'
import './flow.css'

type Gas = keyof typeof palette
type Arrow = [number, number, number?]
const centers = [119, 323, 527, 731, 935]
const ink = { thrust:'#086b82', cold:'#0d649e', hot:'#b55116', mix:'#00695e', exhaust:'#66489c' }

function Route({d,gas,arrows,wide=false}:{d:string;gas:Gas;arrows:Arrow[];wide?:boolean}) {
  return <g fill={palette[gas]} className="b4-conduit">
    <path d={d} fill="none" stroke={palette[gas]} strokeWidth={wide?8:5.5}/>
    <path d={d} fill="none" stroke="#fff" strokeWidth={wide?3:2.35} className="b4-current"/>
    {arrows.map(([x,y,rot=0],i)=><path key={i} transform={`translate(${x} ${y}) rotate(${rot})`} d="M-7 -7 L8 0 L-7 7 L-4 0 Z"/>)}
  </g>
}

function Fan() {
  return <g transform="translate(39 55)">
    <circle r="20" fill="#f7fcfe" stroke={palette.thrust} strokeWidth="2.5"/>
    {Array.from({length:7},(_,i)=><path key={i} d="M0 -3 Q8 -6 6 -14 Q3 -16 -1 -15 Q2 -10 -2 -4Z"
      transform={`rotate(${360*i/7})`} fill={palette.thrust}/>)}
    <circle r="4.5" fill={ink.thrust}/>
    <text y="43" className="b4-caption" fill={ink.thrust}>风扇</text>
  </g>
}

function Cartridge({index,cool,id}:{index:number;cool:boolean;id:string}){
  const s=operating(index,cool)
  return <>
    <rect x="-76" y="237" width="152" height="108" rx="11" fill="#d7e4e7" fillOpacity=".57"/>
    <rect x="-76" y="234" width="152" height="108" rx="11" fill="#fff" stroke="#92abb5" strokeWidth="1.5"/>
    <rect x="-13" y="235" width="26" height="73" fill="#def4ee"/>
    {[-1,1].map(dir=><g key={dir} transform={`translate(${dir*40} 0)`}>
      <rect x="-27" y="242" width="54" height="65" rx="3" fill="#d4e2e6" stroke="#809eaa"/>
      {[0,1,2,3].map(k=><rect key={k} x={-23+k*12} y="265" width="10" height="38"
        rx="1" stroke="#708d98" strokeWidth=".6" fill={`url(#${id}-ribs)`}/>)}
      <text y="259" className="b4-unit">40 kW</text>
    </g>)}
    <path d="M-75 310H75" stroke="#d2e2e7"/>
    <text y="331" x="-44" className="b4-name">{labels[index]}</text>
    <text y="330" x="21" className="b4-temperature" fill={ink.hot}>出气 {s.tout} ℃</text>
    <g fill={ink.mix} className="b4-number">
      <text y="219" x="-13" textAnchor="end">1.939</text>
      <text y="219" x="13" textAnchor="start">{s.tin} ℃</text>
    </g>
    <Route d="M0 196V283" gas="mix" arrows={[[0,257,90]]}/>
    {[-1,1].map(dir=><g key={dir} transform={`scale(${dir} 1)`}>
      <path d={`M0 283H71`} stroke={`url(#${id}-warm)`} strokeWidth="6.5"/>
      <path d="M0 283H71" className="b4-current" stroke="white" strokeWidth="2.4"/>
      <path d="M38 276L52 283L38 290L41 283Z" fill={palette.hot}/>
    </g>)}
    <circle cy="283" r="5.5" fill={palette.mix}/>
    <circle cy="183" r="18" fill="white" stroke="#c3ddd9"/>
    <circle cy="183" r="15.5" fill={palette.mix}/>
    <text y="188" fill="white" className="b4-node">混</text>
  </>
}

export default function Flow({state}:{state:State}){
  const {playing,speed,step,cool}=state
  const svg=useRef<SVGSVGElement>(null)
  const id=useId().replace(/[^a-z0-9]/gi,'')
  const focus=(...steps:number[])=>!step||steps.includes(step)?'':'b4-muted'
  const total=operating(4,cool).total
  const extraVent=(Number(operating(3,cool).vent)-Number(operating(3,false).vent)).toFixed(3)
  // Keep particle positions when changing playback speed or pausing.
  useEffect(()=>{
    const animations=svg.current?.getAnimations?.({subtree:true})??[]
    for(const animation of animations) if(animation instanceof CSSAnimation && animation.animationName==='b4-advect') {
      animation.playbackRate=speed
      if(playing) animation.play()
      else animation.pause()
    }
  },[playing,speed,cool,step])

  return <div className="b4-flow" data-playing={playing?'yes':'no'}>
    <svg ref={svg} viewBox="0 -60 1050 630" role="img" aria-label="风扇推进主流沿外周直通。冷却支流分五路进入引射器。一级局部自回流，逐级掺混，二至五级的排气分别从各级外周向后汇入推进主流。" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id={id+'-warm'} gradientUnits="userSpaceOnUse" x1="8" x2="55" y1="0" y2="0">
          <stop offset="0%" stopColor={palette.mix}/><stop offset="100%" stopColor={palette.hot}/>
        </linearGradient>
        <pattern id={id+'-ribs'} width="46" height="5" patternUnits="userSpaceOnUse">
          <rect width="46" height="5" fill="#aec5cc"/><path d="M0 1H46" stroke="#6f8b98" strokeWidth="1.5"/>
          <path d="M0 3.5H46" stroke="#f3f8f9" strokeWidth="1"/>
        </pattern>
      </defs>
      <g>
        <text x="77" y="34" textAnchor="start" fill={ink.thrust} className="b4-head">推进主流　沿电堆外周直通</text>
        <path d="M59 55H1015" stroke="#d0e9ee" strokeWidth="22" strokeLinecap="round"/>
        <Route d="M59 55H1022" wide gas="thrust" arrows={[[223,55],[427,55],[631,55],[835,55]]}/>
        <path d="M1012 43L1034 55L1012 67L1017 55Z" fill={palette.thrust}/>
        <Fan/>
      </g>
      <g className={focus(1,2)}>
        <Route d="M77 55V93Q77 108 92 108H119" wide gas="cold" arrows={[[77,83,90]]}/>
        <circle cx="77" cy="55" r="5.5" fill={palette.cold} stroke="white" strokeWidth="1.5"/>
        <text x="117" y="92" textAnchor="start" fill={ink.cold} className="b4-head">冷却支流　−12.6 ℃　{total} kg/s</text>
      </g>
      <text x="1027" y="92" textAnchor="end" fill="#506e7a" className="b4-unit">每级目标 2 × 40 kW，每组 4 段　·　流量单位 kg/s</text>
      {centers.map((x,i)=><g key={i} transform={`translate(${x} 0)`}>
        {i>0&&<g className={focus(2)}><Route d="M-204 108H0" wide gas="cold" arrows={[[-102,108]]}/></g>}
        <g className={i===0?focus(1,2):focus(2)}>
          <Route d="M0 108V169" gas="cold" arrows={[[0,144,90]]}/>
          <circle cy="108" r="5.5" fill={palette.cold}/>
          <text x="13" y="141" textAnchor="start" className="b4-number" fill={ink.cold}>{operating(i,cool).cold}</text>
        </g>
        {i<4&&<g className={focus(2)}>
          <Route d="M71 283H90Q101 283 101 272V194Q101 183 112 183H190"
            gas="hot" arrows={[[101,230,-90],[169,183]]}/>
          <text x="145" y="166" className="b4-number" fill={ink.hot}>{operating(i+1,cool).hot}</text>
        </g>}
        {i===0&&<g className={focus(1)}>
          <Route d="M-71 283H-90Q-101 283 -101 272V194Q-101 183 -90 183H-15" gas="hot" arrows={[[-101,230,-90],[-38,183]]}/>
          <text x="-59" y="165" className="b4-number" fill={ink.hot}>{operating(i,cool).hot}</text>
          <path d="M-94 282V366Q-94 377 -83 377H-79" stroke="#c27f50" fill="none" strokeWidth="1.5"/>
          <circle cx="-94" cy="282" r="3" fill="#fff" stroke={palette.hot} strokeWidth="2"/>
          <rect x="-79" y="361" width="155" height="32" rx="7" fill="#f9e8db" stroke="#eec7a9"/>
          <text x="-1" y="382" fill={ink.hot} className="b4-caption">一级热气折返自用</text>
        </g>}
        {i>0&&i<4&&<g className={focus(3)}>
          <Route d="M-71 283H-81Q-92 283 -92 294V386Q-92 402 -76 402H66"
            gas="exhaust" arrows={[[-92,322,90],[66,402]]}/>
          <text x="-13" y="387" className="b4-number" fill={ink.exhaust}>{operating(i,false).vent}</text>
        </g>}
        {i===3&&cool&&<g className={focus(2,3)}>
          <Route d="M88 283V386Q88 402 104 402H173" gas="exhaust" arrows={[[88,343,90],[173,402]]}/>
          <circle cx="88" cy="283" r="5.5" fill="white" stroke={palette.hot} strokeWidth="3"/>
          <text x="138" y="387" className="b4-number" fill={ink.exhaust}>{extraVent}</text>
          <path d="M-75 414V419H172V414" stroke="#ae9bd0" strokeWidth="1.5" fill="none"/>
          <text x="48" y="437" fill={ink.exhaust} className="b4-caption">四级合排 {operating(i,cool).vent}</text>
        </g>}
        {i===4&&<g className={focus(3)}>
          {[-1,1].map(dir=><g key={dir} transform={`scale(${dir} 1)`}>
            <Route d="M71 283H80Q91 283 91 294V353Q91 365 79 365H0" gas="exhaust" arrows={[[91,321,90],[48,365,180]]}/>
          </g>)}
          <Route d="M0 365V386Q0 402 16 402H90" gas="exhaust" arrows={[[90,402]]}/>
          <circle cy="365" r="5" fill={palette.exhaust}/>
          <text x="51" y="387" fill={ink.exhaust} className="b4-number">{operating(i,cool).vent}</text>
        </g>}
        <g className={i===0?focus(1,2):focus(2,3)}><Cartridge index={i} cool={cool} id={id}/></g>
      </g>)}
      <g className={focus(3)}>
        <text x="622" y="468" fill={ink.exhaust} className="b4-head">二至五级分别从外周向后排气，汇入推进主流　合计 {total} kg/s</text>
      </g>
    </svg>
  </div>
}

