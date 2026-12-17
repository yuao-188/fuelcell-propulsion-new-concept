import { useEffect, useId, useRef, useState } from 'react'
import { stages, short, long, net, collection, palette, cruise, gross, type State } from './design'
import './flow.css'

type Gas = keyof typeof palette
type Focus = (...ids: number[]) => string
type Layout = { focus: Focus, uid: string }
const ink = { thrust:'#0f6479', cold:'#075ea8', hot:'#a9480b', mix:'#05665b', exhaust:'#644098', long:'#ae2236' }
const kg = (mass: number) => mass.toFixed(4)
const pwr = (n: number) => n.toFixed(2)+' kW'
const thermal = stages.map(st => (cruise.cold*st.fresh+cruise.hot*st.hot)/st.total)
const tailFraction = (100*long/collection).toFixed(1)+'%'

// The drawing order sets the direction of the moving dots.
function Pipe({ d, gas, size=5 }:{ d:string, gas:Gas, size?:number }){
  return <g className="b4-conduit" fill={palette[gas]}>
    <path d={d} fill="none" stroke={palette[gas]} strokeWidth={size}/>
    <path d={d} stroke="white" strokeWidth={size*.57} className="b4-current"/>
  </g>
}
function Dot({ x, y, gas, r=5.4 }:{x:number,y:number,gas:Gas,r?:number}){
  return <circle cx={x} cy={y} r={r} fill="#fcffff" stroke={palette[gas]} strokeWidth={r*.51}/>
}
function Fan({ x,y,scale=1 }:{x:number,y:number,scale?:number}){
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <circle r="23" fill="white" stroke={palette.thrust} strokeWidth="2.5"/>
    {Array.from({length:9},(_,k)=><path key={k} d="M-1 -3Q9 -9 6 -18Q2 -20 -1 -19Q2 -11 -5 -4Z" transform={`rotate(${40*k})`} fill={palette.thrust}/>)}
    <circle r="4" fill={ink.thrust} stroke="white"/>
  </g>
}
function Mixer({ x, y, scale=1 }:{x:number,y:number,scale?:number}){
  // Top view of the scalloped interface between the two streams.
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <circle r="21" stroke="#78bcb0" strokeWidth="1.7" fill="white"/>
    <circle r="17.5" fill="#dff1eb"/>
    <path d="M0 -14 Q3 -14 4 -9 Q5 -6 8 -8 Q14 -10 13 -6 Q13 -3 9 -2 Q6 0 9 2 Q14 4 13 7 Q12 11 8 8 Q5 6 4 9 Q3 14 0 14 Q-3 14 -4 9 Q-5 6 -8 8 Q-14 10 -13 6 Q-13 3 -9 2 Q-6 0 -9 -2 Q-14 -4 -13 -7 Q-12 -11 -8 -8 Q-5 -6 -4 -9 Q-3 -14 0 -14Z" stroke={palette.mix} strokeWidth="2.6" fill="white"/>
    <circle r="3.5" fill={palette.mix}/>
  </g>
}
function Surfaces({uid}:{uid:string}){
  return <defs>
    <linearGradient id={uid+'-body'}>
      <stop stopColor="#b8cad0"/><stop offset=".14" stopColor="#edf5f6"/><stop offset=".43" stopColor="#fff"/>
      <stop offset=".72" stopColor="#f4f9f9"/><stop offset="1" stopColor="#bed1d6"/>
    </linearGradient>
    <linearGradient id={uid+'-rim'}>
      <stop stopColor="#5d818b"/><stop offset=".17" stopColor="#c3d4d7"/><stop offset=".4" stopColor="#f8fcfc"/>
      <stop offset=".69" stopColor="#c3d4d7"/><stop offset="1" stopColor="#73969e"/>
    </linearGradient>
  </defs>
}
function Stack({i,uid,mobile=false}:{i:number,uid:string,mobile?:boolean}){
  const g=stages[i], w=mobile?36:56+3*i, h=mobile?23:29
  return <g>
    <path d={`M${-w} ${-h}H${w}L${w-6} ${h}H${6-w}Z`} fill={`url(#${uid}-body)`} stroke="#668894" strokeWidth="1.35"/>
    {[-1,1].map(sign=><g key={sign} transform={`scale(${sign} 1)`}>
      {!mobile&&[5,9,13,17].map(a=><path key={a} d={`M${a-w} ${-h}l6 ${2*h}`} stroke="#8aa4ab" strokeWidth="1.25"/>)}
    </g>)}
    {[-1,1].map(sign=>{
      const a=sign>0?w-3:w+3
      return <rect key={sign} x={-a} y={sign*h-3} rx="2" width={a*2} height="6" fill={`url(#${uid}-rim)`} stroke="#73929a"/>
    })}
    <text y={mobile?-3:-4} className="b4-stage">{g.name}</text>
    <text y={mobile?12:16} className="b4-power">{pwr(g.power)}</text>
  </g>
}

function Wide({focus,uid}:Layout){
  // Independent tracks. The first take-off goes below stage one and the long
  // return runs outside it. They join only at the low-pressure inlet.
  const pitch=196, first=148, x5=first+4*pitch, left=first-85
  return <>
    <g className={focus()}>
      <path d="M58 38H1083" stroke="#d1e9ed" strokeWidth="21" strokeLinecap="round"/>
      <Pipe d="M58 38H1090" gas="thrust" size={7}/>
      <Fan x={36} y={38}/>
      <text x="88" y="17" textAnchor="start" className="b4-title" fill={ink.thrust}>推进主流</text>
    </g>
    <text x="1096" y="17" textAnchor="end" className="b4-title" fill="#365e69">巡航目标　{pwr(gross)}</text>
    <g className={focus(1,2,4)}>
      <Pipe d={`M89 38V80Q89 97 106 97H${first}`} gas="cold" size={6}/>
      <Dot x={89} y={38} gas="cold" r={4.8}/>
      <text x="145" y="79" textAnchor="start" fill={ink.cold} className="b4-title">新风　{kg(net)} kg/s　{cruise.cold} ℃</text>
    </g>
    <Mixer x={680} y={76} scale={.49}/>
    <text x="697" y="81" textAnchor="start" className="b4-unit" fill={ink.mix}>波瓣引射器</text>
    <text x="1096" y="81" textAnchor="end" className="b4-unit" fill="#476571">质量流量取约值　kg/s</text>

    <g className={focus(1)}>
      <Pipe d={`M${first} 329V347Q${first} 366 ${first-19} 366H${left+18}Q${left} 366 ${left} 348V177`} gas="hot"/>
      <text x="112" y="350" className="b4-number" fill={ink.hot}>{kg(short)}</text>
      <text x="112" y="395" className="b4-title" fill={ink.hot}>一级短回流</text>
    </g>
    <g className={focus(3,4)}>
      <Pipe d="M344 416H1000" size={7} gas="exhaust"/>
      <text x="648" y="447" className="b4-title" fill={ink.exhaust}>中央汇流　{kg(collection)}</text>
    </g>
    <g className={focus(3)}>
      <Pipe d="M1000 416H1090" gas="exhaust" size={7}/>
      <text x="1041" y="368" className="b4-title" fill={ink.exhaust}>尾部净排</text>
      <text x="1041" y="394" className="b4-number" fill={ink.exhaust}>{kg(net)}</text>
    </g>
    <g className={focus(4)}>
      <Pipe d={`M1000 416V485Q1000 505 980 505H47Q26 505 26 484V196Q26 177 45 177H${left}`} gas="long"/>
      <text x="514" y="488" className="b4-title" fill={ink.long}>尾端长回流　{kg(long)}　·　抽取 {tailFraction}</text>
    </g>
    <g className={focus(3,4)}><Dot x={1000} y={416} gas="long" r={6.2}/></g>
    <g className={focus(1,2,4)}>
      <Pipe d={`M${left} 177H130`} gas="hot"/>
      <Dot x={left} y={177} gas="hot"/>
      <text x="94" y="159" fill={ink.hot} className="b4-number">{kg(stages[0].hot)}</text>
    </g>
    {stages.map((g,i)=>{
      const x=first+i*pitch, core=i===0?focus(1,2,4):focus(2,3)
      return <g key={g.name} transform={`translate(${x} 0)`}>
        <g className={i===0?focus(1,2,4):focus(2)}>
          {i>0&&<Pipe d={`M-${pitch} 97H0`} size={6} gas="cold"/>}
          <Pipe d="M0 97V157" gas="cold"/>
          <Dot x={0} y={97} gas="cold" r={4.6}/>
          <text x="14" y="137" textAnchor="start" className="b4-number" fill={ink.cold}>{kg(g.fresh)}</text>
        </g>
        {i<4&&<g className={focus(2)}>
          <Pipe d="M0 329H80Q98 329 98 311V195Q98 177 116 177H176" gas="hot"/>
          <text x="140" y="159" className="b4-number" fill={ink.hot}>{kg(g.send)}</text>
        </g>}
        {i>0&&<g className={focus(3,4)}>
          <Pipe d="M0 329V416" gas="exhaust"/>
          <text x="-13" y="383" textAnchor="end" className="b4-number" fill={ink.exhaust}>{kg(g.vent)}</text>
          <Dot x={0} y={416} gas="exhaust"/>
        </g>}
        <g className={core}>
          <Pipe d="M0 197V244" gas="mix"/>
          <Mixer x={0} y={177}/>
          <text x="-12" y="226" textAnchor="end" fill={ink.mix} className="b4-number">{kg(g.total)}</text>
          <text x="12" y="226" textAnchor="start" fill={ink.mix} className="b4-number">{thermal[i].toFixed(1)} ℃</text>
          <Pipe d="M0 301V329" gas="hot"/>
          <g transform="translate(0 272)"><Stack i={i} uid={uid}/></g>
          {i<4?<Dot x={0} y={329} gas="hot"/>:<circle cy="329" r="4" fill={palette.exhaust}/>}
        </g>
      </g>
    })}
    <g className={focus(2,3)}>
      <text x={x5+121} y="264" className="b4-unit" fill={ink.hot}>出堆温度</text>
      <text x={x5+121} y="286" className="b4-title" fill={ink.hot}>{cruise.hot} ℃</text>
    </g>
  </>
}

// Tall displays use a separate orthogonal routing. Keeping the two loops on
// opposite sides of the collector avoids crossing any fresh-air branch.
function Tall({focus,uid}:Layout){
  const gap=92, first=125, fresh=34, last=319, tee=554
  return <>
    <text x="350" y="15" textAnchor="end" className="b4-unit" fill="#375863">巡航目标　{pwr(gross)}　·　kg/s</text>
    <g className={focus()}>
      <Pipe d="M34 33H350" gas="thrust" size={6}/>
      <Fan x={34} y={33} scale={.73}/>
      <text x="62" y="19" textAnchor="start" className="b4-caption" fill={ink.thrust}>推进主流</text>
    </g>
    <g className={focus(1,2,4)}>
      <Pipe d="M34 50V125" gas="cold" size={4}/>
      <text x="47" y="74" textAnchor="start" className="b4-caption" fill={ink.cold}>新风</text>
      <text x="47" y="91" textAnchor="start" className="b4-unit" fill={ink.cold}>{kg(net)}</text>
    </g>
    <g className={focus(4)}>
      <Pipe d="M319 554H340Q355 554 355 539V77Q355 61 339 61H140Q124 61 124 77V89" gas="long" size={4}/>
    </g>
    <g className={focus(1)}>
      <Pipe d="M282 125V103Q282 89 268 89H124" gas="hot" size={4}/>
      <text x="210" y="82" className="b4-caption" fill={ink.hot}>短回流　{kg(short)}</text>
    </g>
    <g className={focus(1,2,4)}>
      <Pipe d="M124 89V113" gas="hot" size={4}/>
      <Dot x={124} y={89} gas="hot" r={3.9}/>
    </g>
    <g className={focus(3,4)}>
      <Pipe d={`M${last} ${first+gap}V${tee}`} gas="exhaust" size={5}/>
      <text x="295" y="548" textAnchor="end" className="b4-caption" fill={ink.exhaust}>中央汇流　{kg(collection)}</text>
    </g>
    <g className={focus(3)}>
      <Pipe d="M319 554V611" gas="exhaust" size={5}/>
      <text x="295" y="609" textAnchor="end" className="b4-caption" fill={ink.exhaust}>尾部净排　{kg(net)}</text>
    </g>
    <g className={focus(3,4)}>
      <Dot x={319} y={554} gas="long" r={4.8}/>
    </g>
    <g className={focus(4)}>
      <path d="M299 572H310L318 561" fill="none" stroke={ink.long} strokeWidth="1.2"/>
      <text x="295" y="578" textAnchor="end" className="b4-caption" fill={ink.long}>尾端长回流　{kg(long)}　·　{tailFraction}</text>
    </g>
    <Mixer x={39} y={545} scale={.49}/>
    <text x="54" y="549" textAnchor="start" className="b4-unit" fill={ink.mix}>波瓣引射器</text>
    <text x="20" y="578" textAnchor="start" className="b4-unit" fill={ink.mix}>入口 {thermal[0].toFixed(1)} ℃</text>
    <text x="20" y="609" textAnchor="start" className="b4-unit" fill={ink.hot}>出口 {cruise.hot} ℃</text>
    {stages.map((g,i)=>{
      const y=first+i*gap,core=i===0?focus(1,2,4):focus(2,3)
      return <g key={g.name} transform={`translate(0 ${y})`}>
        <g className={i===0?focus(1,2,4):focus(2)}>
          {i>0&&<Pipe d={`M${fresh} -${gap}V0`} gas="cold" size={4}/>}
          <Pipe d="M34 0H111" gas="cold" size={4}/>
          <Dot x={34} y={0} r={3.8} gas="cold"/>
          <text x="74" y="-8" fill={ink.cold} className="b4-number">{kg(g.fresh)}</text>
        </g>
        {i<4&&<g className={focus(2)}>
          <Pipe d="M282 0V35Q282 49 268 49H138Q124 49 124 63V80" gas="hot" size={4}/>
          <text x="184" y="68" textAnchor="end" className="b4-number" fill={ink.hot}>{kg(g.send)}</text>
        </g>}
        {i>0&&<g className={focus(3,4)}>
          <Pipe d="M282 0H319" gas="exhaust" size={4}/>
          <text x="313" y="-12" textAnchor="end" className="b4-number b4-vent" fill={ink.exhaust}>{kg(g.vent)}</text>
          <Dot x={319} y={0} gas="exhaust" r={3.9}/>
        </g>}
        <g className={core}>
          <Pipe d="M136 0H202" gas="mix" size={4}/>
          <text x="166" y="-9" className="b4-number" fill={ink.mix}>{kg(g.total)}</text>
          <Mixer x={124} y={0} scale={.64}/>
          <Pipe d="M258 0H282" gas="hot" size={4}/>
          {i<4&&<Dot x={282} y={0} gas="hot" r={3.8}/>}
          <g transform="translate(231 0)"><Stack i={i} uid={uid} mobile/></g>
        </g>
      </g>
    })}
  </>
}

export default function Flow({state}:{state:State}){
  const {playing,speed,step}=state
  const container=useRef<HTMLDivElement>(null)
  const [portrait,setPortrait]=useState(false)
  const uid='d4b'+useId().replace(/[^a-z0-9]/gi,'')
  const focus:Focus=(...ids)=>step===0||ids.includes(step)?'':'b4-muted'
  useEffect(()=>{
    const el=container.current!
    const measure=()=>setPortrait(el.clientWidth<625&&el.clientHeight>el.clientWidth)
    measure()
    const observe=new ResizeObserver(measure)
    observe.observe(el)
    return ()=>observe.disconnect()
  },[])
  // Changing speed does not reset dash positions. A layout change remounts the
  // paths, so restore the requested rate and play state there as well.
  useEffect(()=>{
    for(const a of container.current?.getAnimations({subtree:true})??[]){
      if(a instanceof CSSAnimation&&a.animationName==='b4-advect'){
        a.playbackRate=speed
        if(playing) a.play()
        else a.pause()
      }
    }
  },[playing,speed,portrait,step])
  return <div ref={container} className="b4-flow" data-playing={playing?'yes':'no'} data-axis={portrait?'vertical':'horizontal'}>
    <svg viewBox={portrait?'0 0 375 630':'0 0 1120 526'} role="img"
      aria-label={`风扇推进主流向后直通，五路新风分别经波瓣引射器进入五个整环堆。一级短回流 ${kg(short)} kg/s，二至五级中央汇流 ${kg(collection)} kg/s，尾端长回流 ${kg(long)} kg/s，净排 ${kg(net)} kg/s。`}>
      <Surfaces uid={uid}/>
      {portrait?<Tall focus={focus} uid={uid}/>:<Wide focus={focus} uid={uid}/>}
    </svg>
  </div>
}
