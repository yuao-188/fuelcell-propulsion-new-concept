import { useEffect, useId, useRef } from 'react'
import { labels, operating, palette, type State } from './design'
import './flow.css'

type Gas = keyof typeof palette
type Arrow = [number, number, number?]
const centers = [119, 323, 527, 731, 935]
const ink = { cold:'#0d649e', hot:'#b55116', mix:'#00695e', exhaust:'#66489c' }

function Route({d,gas,arrows,wide=false}:{d:string;gas:Gas;arrows:Arrow[];wide?:boolean}) {
  return <g fill={palette[gas]} className="b4-conduit">
    <path d={d} fill="none" stroke={palette[gas]} strokeWidth={wide?8:5.5}/>
    <path d={d} fill="none" stroke="#fff" strokeWidth={wide?3:2.35} className="b4-current"/>
    {arrows.map(([x,y,rot=0],i)=><path key={i} transform={`translate(${x} ${y}) rotate(${rot})`} d="M-7 -7 L8 0 L-7 7 L-4 0 Z"/>)}
  </g>
}

function Fan() {
  return <g transform="translate(43 108)">
    <circle r="19" fill="#f7fcfe" stroke={palette.cold} strokeWidth="2.5"/>
    {Array.from({length:7},(_,i)=><path key={i} d="M0 -3 Q8 -6 6 -14 Q3 -16 -1 -15 Q2 -10 -2 -4Z"
      transform={`rotate(${360*i/7})`} fill={palette.cold}/>)}
    <circle r="4.5" fill={ink.cold}/>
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
      <rect x="-23" y="265" width="46" height="38" rx="1" fill={`url(#${id}-ribs)`}/>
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
    <svg ref={svg} viewBox="0 0 1050 530" role="img" aria-label="风扇新风分五路进入引射器。一级局部自回流，逐级掺混，二至五级的剩余热气沿内环排出。" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id={id+'-warm'} gradientUnits="userSpaceOnUse" x1="8" x2="55" y1="0" y2="0">
          <stop offset="0%" stopColor={palette.mix}/><stop offset="100%" stopColor={palette.hot}/>
        </linearGradient>
        <pattern id={id+'-ribs'} width="46" height="5" patternUnits="userSpaceOnUse">
          <rect width="46" height="5" fill="#aec5cc"/><path d="M0 1H46" stroke="#6f8b98" strokeWidth="1.5"/>
          <path d="M0 3.5H46" stroke="#f3f8f9" strokeWidth="1"/>
        </pattern>
      </defs>
      <g className={focus(1,2)}>
        <text x="24" y="79" textAnchor="start" fill={ink.cold} className="b4-head">风扇新风　−12.6 ℃　{total} kg/s</text>
        <Fan/>
        <Route d="M63 108H119" wide gas="cold" arrows={[[89,108]]}/>
      </g>
      <text x="1027" y="79" textAnchor="end" fill="#587480" className="b4-unit">各级 80 kW　/　支路流量单位 kg/s</text>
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
          <text x="-59" y="165" className="b4-number" fill={ink.hot}>0.969</text>
          <path d="M-94 282V366Q-94 377 -83 377H-79" stroke="#c27f50" fill="none" strokeWidth="1.5"/>
          <circle cx="-94" cy="282" r="3" fill="#fff" stroke={palette.hot} strokeWidth="2"/>
          <rect x="-79" y="361" width="155" height="32" rx="7" fill="#f9e8db" stroke="#eec7a9"/>
          <text x="-1" y="382" fill={ink.hot} className="b4-caption">一级热气折返自用</text>
        </g>}
        {i>0&&i<4&&<g className={focus(3)}>
          <Route d="M-71 283H-81Q-92 283 -92 294V420" gas="exhaust" arrows={[[-92,355,90]]}/>
          <text x="-80" y="381" textAnchor="start" className="b4-number" fill={ink.exhaust}>0.969</text>
        </g>}
        {i===3&&cool&&<g className={focus(2,3)}>
          <Route d="M101 283V420" gas="exhaust" arrows={[[101,355,90]]}/>
          <circle cx="101" cy="283" r="6" fill="white" stroke={palette.hot} strokeWidth="3"/>
          <text x="90" y="381" textAnchor="end" className="b4-number" fill={ink.exhaust}>0.267</text>
          <text y="401" fill={ink.exhaust} className="b4-unit">四级合排 1.236</text>
        </g>}
        {i===4&&<g className={focus(3)}>
          {[-1,1].map(dir=><g key={dir} transform={`scale(${dir} 1)`}>
            <Route d="M71 283H80Q91 283 91 294V353Q91 365 79 365H0" gas="exhaust" arrows={[[91,321,90],[48,365,180]]}/>
          </g>)}
          <Route d="M0 365V420" gas="exhaust" arrows={[[0,392,90]]}/>
          <text x="13" y="398" textAnchor="start" fill={ink.exhaust} className="b4-number">1.939</text>
        </g>}
        <g className={i===0?focus(1,2):focus(2,3)}><Cartridge index={i} cool={cool} id={id}/></g>
      </g>)}
      <g className={focus(3)}>
        <Route d="M231 420H1026" gas="exhaust" wide arrows={[[326,420],[530,420],[732,420],[1019,420]]}/>
        {[231,435,639,...(cool?[832]:[]),935].map(x=><circle key={x} cx={x} cy="420" r="5.5" fill={palette.exhaust}/>)}
        <text x="1027" y="451" textAnchor="end" fill={ink.exhaust} className="b4-head">内环汇流排出　{total} kg/s</text>
      </g>
    </svg>
  </div>
}

