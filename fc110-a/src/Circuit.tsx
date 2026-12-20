import {labels,coneAngle} from './design'
import './circuit.css'

const air='#127ac2', wet='#1c97a2', liquid='#7557bd', fuel='#16965a', spent='#c77a23', water='#4d789e', heat='#ca6048'
const title='单级离心压气机向四级电堆并联供气。四级冷却尾气通过蛛网式换热器为液氢气化复温，气氢经调压、引射后并联供给四级。阴极左上进、右下出，阳极右上进、左下出。阴极尾气分水后经背压阀排向尾喷，阳极尾气分水后返回引射器，另设独立吹扫和排水接口。'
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
    <rect x="-42" y="-60" width="84" height="103" rx="11" fill="#fff" stroke="#8ba5aa" strokeWidth="1.8"/>
    <path d="M-23 -60V-50H23V-60" stroke={heat} strokeWidth="4" fill="none" strokeLinejoin="round"/>
    <path d="M-37 -43H37" stroke="#8ba5aa" strokeWidth="1.6"/>
    <path d="M-42 0H-35" stroke={liquid} strokeWidth="4"/>
    <circle r="36" fill="#eff0fa" stroke={liquid} strokeWidth="3.3"/>
    <g fill="none">
      {Array.from({length:8},(_,i)=><circle key={i} r={11+3*i} stroke={i<4?'#389b8d':'#907bcc'} strokeWidth="1.4"/>)}
      {Array.from({length:12},(_,i)=><path key={i} transform={`rotate(${i*30+15})`} stroke={i%2?fuel:liquid} strokeWidth="2.4" strokeLinecap="round" d={i%2?'M0 8V32':'M0 11V36'}/>)}
    </g>
    <path d="M0 0H41" stroke="#fff" strokeWidth="6.5"/>
    <path d="M0 0H42" stroke={fuel} strokeWidth="3.8"/>
    <circle r="7.3" fill="#fff" stroke={fuel} strokeWidth="3"/>
  </g>
}
// Upper half-stack, viewed from the side. The two paths lie on opposite
// faces. A white bridge at their projected crossing indicates no junction.
const setback=22*Math.tan(coneAngle*Math.PI/180)
function Stack({i}:{i:number}){
  return <g>
    <g transform={`skewY(${coneAngle})`}>
      <rect x="-41" y="0" width="82" height="120" rx="9" fill="white" stroke="#7c949f" strokeWidth="1.75"/>
      <rect x="-37" y="26" width="74" height="68" rx="5" fill="#eaf1f3"/>
      <Run d="M-22 0V8M-22 27V46L0 66.5" c={air} branch/>
      <Run d="M0 66.5L22 87V93M22 112V120" c={wet} branch/>
      <path d="M14 53L-14 80" stroke="white" strokeWidth="11" fill="none"/>
      <Run d="M22 0V8M22 27V46L0 66.5" c={fuel} branch/>
      <Run d="M0 66.5L-22 87V93M-22 112V120" c={spent} branch/>
    </g>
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
    <Run c={air} d="M25 62H698"/>
    <Port x={25} y={62} c={air}/>
    <Compressor x={123} y={62}/>
    <text x="44" y="44">空气</text>
    <text x="123" y="113">单级离心压气机</text>
    <text x="368" y="39" fill="#0b67a8">阴极进气总管</text>
    <text x="25" y="157" textAnchor="start" fill="#075e9e">阴极面　左上进 · 右下出</text>
    <text x="25" y="187" textAnchor="start" fill="#08683f">阳极面　右上进 · 左下出</text>
    <Run c={wet} d="M337 349H807V132H990"/>
    <text x="513" y="384" fill="#0e747e">阴极尾气</text>
    <Run c={water} d="M855 163V199" branch/>
    <Port x={855} y={199} c={water}/>
    <Separator x={855} y={132} c={wet}/>
    <Valve x={934} y={132} c={wet}/>
    <Port x={990} y={132} c={wet}/>
    <text x="855" y="82">气水分离</text>
    <text x="934" y="98">背压阀</text>
    <text x="994" y="164" textAnchor="end" fill="#0e747e">接尾喷</text>
    <text x="872" y="205" textAnchor="start" fill="#49667b">阴极排水</text>
    <Run c={spent} d="M293 414H907V510H221V430"/>
    <Run c={fuel} d="M132 414H255V132H742"/>
    {labels.map((label,i)=>{
      const x=315+135*i
      return <g key={label} transform={`translate(${x} 0)`}>
        <path d="M-22 119V145M-22 336V362" stroke="#eff5f6" strokeWidth="11"/>
        <Run d={`M-22 62V${180-setback}`} c={air} branch/>
        <Run d={`M22 132V${180+setback}`} c={fuel} branch/>
        <Run d={`M-22 ${300-setback}V414`} c={spent} branch/>
        <Run d={`M22 ${300+setback}V349`} c={wet} branch/>
        <Port x={-22} y={62} c={air}/><Port x={22} y={132} c={fuel}/>
        <Port x={-22} y={414} c={spent}/><Port x={22} y={349} c={wet}/>
        <g transform="translate(0 180)"><Stack i={i}/></g>
      </g>
    })}
    <text x="513" y="114" fill="#0b7846">供氢总管</text>
    <text x="513" y="446" fill="#94500d">阳极尾气</text>
    <Run c={water} d="M834 445V466" branch/>
    <Port x={834} y={466} c={water}/>
    <Separator x={834} y={414} c={spent}/>
    <text x="862" y="368">气水分离</text>
    <text x="834" y="491" fill="#49667b">阳极排水</text>
    <Run c={spent} d="M907 430H990" branch/>
    <Port x={907} y={430} c={spent}/><Port x={990} y={430} c={spent}/>
    <Valve x={952} y={430} c={spent}/>
    <text x="952" y="464" fill="#94500d">吹扫口</text>
    <text x="535" y="540" fill="#94500d">分水回氢 · 接引射器吸口</text>
    <Run c={liquid} d="M19 414H48"/>
    <Port x={19} y={414} c={liquid}/>
    <text x="30" y="449" fill="#6442a9">液氢</text>
    <Valve x={160} y={414} c={fuel}/>
    <text x="160" y="454">调压阀</text>
    <Ejector x={224} y={414}/>
    <text x="243" y="385" textAnchor="end">氢引射器</text>
    <Run c={heat} d="M22 288H67V354M113 354V288H174"/>
    <Port x={22} y={288} c={heat}/><Port x={174} y={288} c={heat}/>
    <text x="22" y="231" textAnchor="start" fill="#9c402c">第四级冷却尾气</text>
    <text x="22" y="269" textAnchor="start">热侧入口</text>
    <text x="127" y="269" textAnchor="start">接固定喷口</text>
    <Heater x={90} y={414}/>
    <text x="88" y="486" fill="#503e89">蛛网式换热器</text>
    <text x="88" y="515" className="rc-caption">隔壁气化与复温</text>
  </svg>
}
function Tall(){
  const xs=labels.map((_,i)=>54+i*94)
  return <svg viewBox="0 0 420 704" className="rc-tall" role="img" aria-label={title}>
    <Run c={air} d="M16 61H149V138"/>
    <Port x={16} y={61} c={air}/>
    <Compressor x={76} y={61}/>
    <text x="76" y="21">单级离心压气机</text>
    <text x="135" y="114" textAnchor="end" fill="#0b67a8">阴极进气</text>
    <Run c={wet} d="M76 329H383V124H197V61H406"/>
    <Separator x={242} y={61} c={wet}/>
    <Run c={water} d="M242 94V109" branch/>
    <Port x={242} y={109} c={water}/>
    <Valve x={317} y={61} c={wet}/>
    <Port x={406} y={61} c={wet}/>
    <text x="242" y="20">分水</text>
    <text x="317" y="23">背压阀</text>
    <text x="406" y="86" textAnchor="end">接尾喷</text>
    <text x="254" y="114" textAnchor="start" fill="#49667b">排水</text>
    <text x="380" y="114" textAnchor="end" fill="#0e747e">阴极尾气</text>
    <Run d="M149 138H32 M149 138H314" c={air} branch/>
    <Run d="M32 353H369V557H284V505" c={spent} branch/>
    <path d="M377 166H389M363 490H375" stroke="#eff5f6" strokeWidth="10"/>
    <Run d="M126 490H405V166H76" c={fuel} branch/>
    <text x="185" y="158" fill="#0b7846">供氢</text>
    {xs.map((x,i)=><g key={x} transform={`translate(${x} 0)`}>
      <path d="M-22 161V171M-22 324V334" stroke="#eff5f6" strokeWidth="10"/>
      <Run d={`M-22 138V${185-setback}`} c={air} branch/>
      <Run d={`M22 166V${185+setback}`} c={fuel} branch/>
      <Run d={`M-22 ${305-setback}V353`} c={spent} branch/>
      <Run d={`M22 ${305+setback}V329`} c={wet} branch/>
      <Port x={-22} y={138} c={air}/><Port x={22} y={166} c={fuel}/>
      <Port x={-22} y={353} c={spent}/><Port x={22} y={329} c={wet}/>
      <g transform="translate(0 185)"><Stack i={i}/></g>
    </g>)}
    <Run d="M12 490H55" c={liquid}/>
    <Port x={12} y={490} c={liquid}/>
    <Run d="M18 411H65V430 M111 430V411H167" c={heat}/>
    <Port x={18} y={411} c={heat}/><Port x={167} y={411} c={heat}/>
    <text x="11" y="392" textAnchor="start" fill="#9c402c">四级冷却尾气</text>
    <text x="164" y="392" fill="#9c402c">固定喷口</text>
    <Heater x={88} y={490}/>
    <text x="24" y="518" fill="#6442a9">液氢</text>
    <text x="88" y="560" fill="#503e89">蛛网式换热器</text>
    <text x="88" y="582" className="rc-caption">隔壁气化与复温</text>
    <Valve x={184} y={490} c={fuel}/>
    <text x="184" y="524">调压阀</text>
    <Ejector x={287} y={490}/>
    <text x="287" y="461">氢引射器</text>
    <text x="349" y="380" textAnchor="end" fill="#94500d">阳极尾气</text>
    <Separator x={369} y={557} c={spent}/>
    <text x="337" y="542" textAnchor="end">分水</text>
    <Run c={water} d="M369 590V622" branch/>
    <Port x={369} y={622} c={water}/>
    <text x="406" y="648" textAnchor="end" fill="#49667b">阳极排水</text>
    <Run c={spent} d="M284 557V622H95" branch/>
    <Port x={284} y={557} c={spent}/><Port x={95} y={622} c={spent}/>
    <Valve x={193} y={622} c={spent}/>
    <text x="95" y="648" fill="#94500d">吹扫口</text>
    <text x="270" y="549" textAnchor="end" fill="#94500d">回氢</text>
    <text x="107" y="687" fill="#075e9e">阴极面　左上进 · 右下出</text>
    <text x="313" y="687" fill="#08683f">阳极面　右上进 · 左下出</text>
  </svg>
}
export default function Circuit(){
  return <div className="rc-system"><Wide/><Tall/></div>
}
