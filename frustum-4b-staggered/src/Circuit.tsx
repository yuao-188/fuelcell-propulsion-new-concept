import {labels} from './design'
import './circuit.css'

const air='#127ac2', wet='#1c97a2', liquid='#7851bf', fuel='#16965a', spent='#c77a23', water='#61839f', heat='#ca6048'
const title='单级压气机和预热后的氢气分别向五级电堆并联供气。阴极左上进、右下出，阳极右上进、左下出。阴极尾气分水后经背压阀排向尾喷，阳极尾气分水后返回引射器，另设独立吹扫和排水接口。'
function Run({d,c,branch=false}:{d:string,c:string,branch?:boolean}){
  const w=branch?3.4:5
  return <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} stroke={c} strokeWidth={w}/>
    <path d={d} stroke="white" strokeWidth={w*.58} className="rc-pulse"/>
  </g>
}
function Port({x,y,c}:{x:number,y:number,c:string}){
  return <circle cx={x} cy={y} r="4.5" stroke={c} strokeWidth="2.5" fill="#fff"/>
}
function Valve({x,y,c}:{x:number,y:number,c:string}){
  return <g transform={`translate(${x} ${y})`} stroke={c} strokeWidth="2.5" strokeLinejoin="round">
    <path d="M0 0V-15 M-7 -15H7" strokeLinecap="round"/>
    <path d="M-14 -10L14 10V-10L-14 10Z" fill="#fcffff"/>
    <circle r="3.8" fill={c}/>
  </g>
}
function Compressor({x,y}:{x:number,y:number}){
  return <g transform={`translate(${x} ${y})`}>
    <circle r="25" stroke={air} strokeWidth="2.5" fill="#f9fdff"/>
    {Array.from({length:9},(_,i)=><path key={i} d="M-1 -4 Q5 -7 7 -17 Q11 -15 11 -13 Q9 -5 2 -3Z" transform={`rotate(${40*i})`} fill={air}/>)}
    <circle r="5" fill="#104f86" stroke="white" strokeWidth="2"/>
  </g>
}
function Separator({x,y,c}:{x:number,y:number,c:string}){
  return <g transform={`translate(${x} ${y})`}>
    <rect x="-20" y="-31" width="40" height="64" rx="13" fill="#fff" stroke={c} strokeWidth="2.3"/>
    <path d="M-16 16Q-9 12 0 16 T16 16V20Q16 29 7 29H-7Q-16 29 -16 20Z" fill="#b5d4e7"/>
    <path d="M-13 -19H13M-13 -14H13" stroke={c} strokeWidth="2" strokeLinecap="round"/>
    <path d="M0 -8 Q12 6 0 9 Q-12 6 0 -8" fill={water}/>
  </g>
}
function Ejector({x,y}:{x:number,y:number}){
  return <g transform={`translate(${x} ${y})`}>
    <path d="M-30 -13H-10L6 -6L31 -12V12L6 6L-10 13H-30Z" fill="#fff" stroke={fuel} strokeWidth="2.5" strokeLinejoin="round"/>
    <path d="M-30 -6L-7 -2V2L-30 6Z" fill={fuel}/>
    <path d="M-3 16V9L1 3" fill="none" stroke={spent} strokeWidth="3"/>
  </g>
}
function Heater({x,y}:{x:number,y:number}){
  return <g transform={`translate(${x} ${y})`}>
    <rect x="-40" y="-44" width="80" height="70" rx="10" fill="white" stroke="#78949a" strokeWidth="2"/>
    <path d="M-23 -44V-32H23V-44" stroke={heat} strokeWidth="4" fill="none" strokeLinejoin="round"/>
    <path d="M-35 -21H35" stroke="#78949a" strokeWidth="2"/>
    <path d="M-39 0H-29 Q-22 -30 -15 0 T-1 0 T13 0 T27 0 H39" fill="none" stroke={liquid} strokeWidth="3.2"/>
    <path d="M-1 0Q6 -30 13 0 T27 0 H39" fill="none" stroke={fuel} strokeWidth="3.2"/>
  </g>
}
// Upper half-stack, viewed from the side. The two paths lie on opposite
// faces. A white bridge at their projected crossing indicates no junction.
function Stack({i}:{i:number}){
  return <g>
    <rect x="-41" y="0" width="82" height="120" rx="9" fill="white" stroke="#7c949f" strokeWidth="1.75"/>
    <rect x="-37" y="26" width="74" height="68" rx="5" fill="#eaf1f3"/>
    <Run d="M-22 0V8M-22 27V46L0 66.5" c={air} branch/>
    <Run d="M0 66.5L22 87V93M22 112V120" c={wet} branch/>
    <path d="M14 53L-14 80" stroke="white" strokeWidth="11" fill="none"/>
    <Run d="M22 0V8M22 27V46L0 66.5" c={fuel} branch/>
    <Run d="M0 66.5L-22 87V93M-22 112V120" c={spent} branch/>
    <text y="44" fill="#254953" fontSize="17" fontWeight="700">{labels[i]}</text>
    <g fontSize="15" fontWeight="650">
      <text x="-22" y="23" fill="#075e9e">进气</text>
      <text x="22" y="23" fill="#08683f">进氢</text>
      <text x="-22" y="109" fill="#94500d">出氢</text>
      <text x="22" y="109" fill="#0e747e">出气</text>
    </g>
  </g>
}
function Wide(){
  return <svg viewBox="0 0 1020 570" role="img" aria-label={title} className="rc-wide">
    <Run c={air} d="M25 62H717"/>
    <Port x={25} y={62} c={air}/>
    <Compressor x={123} y={62}/>
    <text x="44" y="44">空气</text>
    <text x="123" y="113">单级压气机</text>
    <text x="368" y="39" fill="#0b67a8">阴极进气总管</text>
    <text x="25" y="157" textAnchor="start" fill="#075e9e">阴极面　左上进 · 右下出</text>
    <text x="25" y="187" textAnchor="start" fill="#08683f">阳极面　右上进 · 左下出</text>
    <Run c={wet} d="M337 349H807V132H990"/>
    <text x="452" y="384" fill="#0e747e">阴极尾气</text>
    <Run c={water} d="M855 163V199" branch/>
    <Port x={855} y={199} c={water}/>
    <Separator x={855} y={132} c={wet}/>
    <Valve x={934} y={132} c={wet}/>
    <Port x={990} y={132} c={wet}/>
    <text x="855" y="82">气水分离</text>
    <text x="934" y="98">背压阀</text>
    <text x="994" y="164" textAnchor="end" fill="#0e747e">接尾喷</text>
    <text x="872" y="205" textAnchor="start" fill="#49667b">阴极排水</text>
    <Run c={spent} d="M293 414H907V507H221V425"/>
    <Run c={fuel} d="M93 414H255V132H761"/>
    {labels.map((label,i)=>{
      const x=315+106*i
      return <g key={label} transform={`translate(${x} 0)`}>
        <path d="M-22 119V145M-22 336V362" stroke="#eff5f6" strokeWidth="11"/>
        <Run d="M-22 62V180" c={air} branch/>
        <Run d="M22 132V180" c={fuel} branch/>
        <Run d="M-22 300V414" c={spent} branch/>
        <Run d="M22 300V349" c={wet} branch/>
        <Port x={-22} y={62} c={air}/><Port x={22} y={132} c={fuel}/>
        <Port x={-22} y={414} c={spent}/><Port x={22} y={349} c={wet}/>
        <g transform="translate(0 180)"><Stack i={i}/></g>
      </g>
    })}
    <text x="452" y="114" fill="#0b7846">供氢总管</text>
    <text x="478" y="446" fill="#94500d">阳极尾气</text>
    <Run c={water} d="M834 445V466" branch/>
    <Port x={834} y={466} c={water}/>
    <Separator x={834} y={414} c={spent}/>
    <text x="862" y="368">气水分离</text>
    <text x="834" y="491" fill="#49667b">阳极排水</text>
    <Run c={spent} d="M907 430H990" branch/>
    <Port x={907} y={430} c={spent}/><Port x={990} y={430} c={spent}/>
    <Valve x={952} y={430} c={spent}/>
    <text x="952" y="464" fill="#94500d">吹扫口</text>
    <text x="535" y="540" fill="#94500d">分水后回氢 · 接引射器吸口</text>
    <Run c={liquid} d="M19 414H92"/>
    <Port x={19} y={414} c={liquid}/>
    <text x="30" y="449" fill="#6442a9">液氢</text>
    <Valve x={160} y={414} c={fuel}/>
    <text x="160" y="454">调压阀</text>
    <Ejector x={224} y={414}/>
    <text x="243" y="385" textAnchor="end">氢引射器</text>
    <Run c={heat} d="M22 288H67V374M113 374V288H174"/>
    <Port x={22} y={288} c={heat}/><Port x={174} y={288} c={heat}/>
    <text x="22" y="231" textAnchor="start" fill="#9c402c">末级后汇流冷却气</text>
    <text x="22" y="269" textAnchor="start">热侧入口</text>
    <text x="127" y="269" textAnchor="start">回排气段</text>
    <Heater x={90} y={414}/>
    <text x="88" y="486" fill="#503e89">螺旋气化预热器</text>
    <text x="88" y="515" className="rc-caption">两侧隔壁换热</text>
  </svg>
}
function Tall(){
  return <svg viewBox="0 0 394 686" className="rc-tall" role="img" aria-label={title}>
    <Run c={air} d="M21 54H144V135"/>
    <Port x={21} y={54} c={air}/>
    <Compressor x={72} y={54}/>
    <text x="72" y="16">单级压气机</text>
    <text x="134" y="105" textAnchor="end" fill="#0b67a8">阴极进气</text>
    <Run c={wet} d="M61 290H372V125H207V54H378"/>
    <Separator x={250} y={54} c={wet}/>
    <Run c={water} d="M250 87V105" branch/>
    <Port x={250} y={105} c={water}/>
    <Valve x={319} y={54} c={wet}/>
    <Port x={378} y={54} c={wet}/>
    <text x="250" y="15">分水</text>
    <text x="319" y="20">背压阀</text>
    <text x="381" y="83" textAnchor="end">接尾喷</text>
    <text x="260" y="111" textAnchor="start">排水</text>
    <text x="369" y="110" textAnchor="end" fill="#0e747e">阴极尾气</text>
    <Run d="M144 135H25M144 135H313" c={air} branch/>
    <Run d="M25 303H350V519H284V461" c={spent} branch/>
    <path d="M366 157H378 M344 450H356" stroke="#eff5f6" strokeWidth="9"/>
    <Run d="M100 450H385V157H61" c={fuel} branch/>
    <text x="174" y="152" textAnchor="start" fill="#0b7846">供氢总管</text>
    {labels.map((label,i)=><g key={label} transform={`translate(${43+i*72} 0)`}>
      <path d="M-18 152V162 M-18 284V296" stroke="#eff5f6" strokeWidth="8"/>
      <path d="M-18 135V166" stroke={air} strokeWidth="3"/>
      <path d="M18 157V166" stroke={fuel} strokeWidth="3"/>
      <path d="M-18 276V303" stroke={spent} strokeWidth="3"/>
      <path d="M18 276V290" stroke={wet} strokeWidth="3"/>
      <g transform="translate(0 166) scale(.82 .92)"><Stack i={i}/></g>
    </g>)}
    <Run d="M22 450H94" c={liquid}/>
    <Port x={22} y={450} c={liquid}/>
    <Run d="M23 368H72V409 M118 409V368H172" c={heat}/>
    <Port x={23} y={368} c={heat}/><Port x={172} y={368} c={heat}/>
    <text x="16" y="347" textAnchor="start" fill="#9c402c">汇流冷却气</text>
    <text x="112" y="347" textAnchor="start" fill="#9c402c">回排气段</text>
    <Heater x={95} y={450}/>
    <text x="36" y="477" fill="#6442a9">液氢</text>
    <text x="93" y="505" fill="#503e89">螺旋气化预热器</text>
    <text x="93" y="530" className="rc-caption">两侧隔壁换热</text>
    <Valve x={188} y={450} c={fuel}/>
    <text x="188" y="482">调压阀</text>
    <Ejector x={287} y={450}/>
    <text x="287" y="419">氢引射器</text>
    <text x="338" y="344" textAnchor="end" fill="#94500d">阳极尾气</text>
    <Separator x={350} y={519} c={spent}/>
    <text x="320" y="501" textAnchor="end">分水</text>
    <Run c={water} d="M350 552V597" branch/>
    <Port x={350} y={597} c={water}/>
    <text x="383" y="628" textAnchor="end">阳极排水</text>
    <Run c={spent} d="M284 519V597H92" branch/>
    <Port x={284} y={519} c={spent}/><Port x={92} y={597} c={spent}/>
    <Valve x={187} y={597} c={spent}/>
    <text x="91" y="628" fill="#94500d">吹扫口</text>
    <text x="270" y="514" textAnchor="end" fill="#94500d">回氢</text>
    <text x="100" y="670" fill="#075e9e">阴极面　左上进 · 右下出</text>
    <text x="294" y="670" fill="#08683f">阳极面　右上进 · 左下出</text>
  </svg>
}
export default function Circuit(){
  return <div className="rc-system"><Wide/><Tall/></div>
}
