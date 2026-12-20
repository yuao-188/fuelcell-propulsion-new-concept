import {useId} from 'react'
import {fanD, compressor, splitD, envelopeD, stages, openArea} from './design'
import './projection.css'

export default function Projection(){
 const key='fan'+useId().replace(/[^a-z0-9]/gi,'')
 const paint=(name:string)=>'url(#'+key+name+')'
 const outer=200, inner=outer*splitD/fanD
 const last=stages[stages.length-1], stack=outer*2*last.frontRo/fanD, bore=outer*2*last.frontRi/fanD
 const width=+((fanD-splitD)/2).toFixed(2), share=1-(splitD/fanD)**2
 const at=(inner+outer)/2
 return <div className="b4-projection">
  <svg viewBox="-217 -217 434 434" role="img" aria-label={`前端风扇直径 ${fanD} 毫米。内外涵分隔直径 ${splitD} 毫米，单边留出 ${width} 毫米。`}>
   <defs>
    <linearGradient id={key+"lip"} x1=".15" y1="0" x2=".78" y2=".95">
      <stop stopColor="#76929b"/><stop offset=".24" stopColor="#f8ffff"/><stop offset=".43" stopColor="#91a4af"/><stop offset=".64" stopColor="#e7eff1"/><stop offset="1" stopColor="#697f8d"/>
    </linearGradient>
    <linearGradient id={key+"blade"} x1=".16" x2=".81" y1=".31" y2=".68">
      <stop stopColor="#f1fcfd"/><stop offset=".18" stopColor="#bceae7"/><stop offset=".64" stopColor="#80c9c6"/><stop offset="1" stopColor="#429b9c"/>
    </linearGradient>
    <radialGradient id={key+"core"}>
      <stop stopColor="#a0b2b9"/><stop offset=".72" stopColor="#475d69"/><stop offset=".95" stopColor="#6e8590"/><stop offset="1" stopColor="#2b414d"/>
    </radialGradient>
    <radialGradient id={key+"hub"} cx=".36" cy=".31" r=".72">
      <stop stopColor="#f9fcfe"/><stop offset=".5" stopColor="#b3c9d1"/><stop offset=".9" stopColor="#79949f"/><stop offset="1" stopColor="#365363"/>
    </radialGradient>
   </defs>
   <circle r="207" fill={paint('lip')} stroke="#89a0a9"/>
   <circle r="202" fill="#347779" stroke="#365662"/>
   {/* The GLB rotor has 16 blades, each sweeping about 13 degrees from midspan to tip. */}
   {Array.from({length:16},(_,i)=><g key={i} transform={`rotate(${22.5*i})`}>
     <path d="M-9.5 -99 Q0 -146 27.7 -198 A200 200 0 0 1 78.1 -184.1 Q39 -136 24 -96 Z" fill={paint('blade')} stroke="#dcf7f4" strokeWidth=".5"/>
     <path d="M-5 -99 Q6 -145 33 -196.4" stroke="#fff" strokeOpacity=".66" strokeWidth=".85" fill="none"/>
     <path d="M18 -98 Q36 -138 69 -187" stroke="#125c64" strokeOpacity=".2" strokeWidth=".8" fill="none"/>
   </g>)}
   <circle r={outer} fill="none" stroke="#0a7071" strokeWidth="2"/>
   <circle r={inner} fill="#e9f3f4" stroke="#defafa" strokeWidth="1.05" strokeDasharray="3 2"/>
   <circle r={outer*envelopeD/fanD} fill="#d9a259" stroke="#90531f" strokeWidth=".7"/>

   <circle r={stack} fill={paint('core')} stroke="#354d59" strokeWidth="1.7"/>
   <circle r={(stack+bore)/2} fill="none" stroke="#344654" strokeDasharray={`0.67 ${Math.PI*(stack+bore)/204-.67}`} strokeWidth={stack-bore-5}/>
   <circle r={bore} fill="#273d49" stroke="#cddce0" strokeWidth="2.5"/>
   <circle r={outer*2*last.ri/fanD} fill={paint('hub')} stroke="#9bb7c2" strokeWidth="1.2"/>
   <circle r={outer*compressor.mouthD/fanD} fill="#577d92" stroke="#dfedf1" strokeWidth="1.1"/>
   <circle r={outer*compressor.passageD/fanD} fill="#103444" stroke="#324c60" strokeWidth=".9"/>
   <circle r="3.9" fill={paint('hub')}/>
   <g className="bp-dim">
    <path d={`M${inner} 0H${outer}`} stroke="#f2ffff" strokeWidth="5"/>
    <path d={`M${inner} 0H${outer}`} stroke="#124a51" strokeWidth="1.8"/>
    <path d={`M${inner} 0l10 -4v8Z M${outer} 0l-10 -4v8Z`} fill="#124a51"/>
    <rect x={at-45} y="-32" width="90" height="24" rx="5" fill="#f5ffff" />
    <text x={at} y="-15" textAnchor="middle" fontSize="15" fontWeight="650" fill="#134c53">{width} mm</text>
   </g>
  </svg>
  <div className="bp-read">
    <div className="bp-title">外涵投影面积</div>
    <div className="bp-amount">{openArea.toFixed(3)} <small>m²</small></div>
    <div className="bp-percent">占风扇圆盘的 <strong>{(100*share).toFixed(1)}%</strong></div>
    <div className="bp-key">
     <div><i/>风扇叶尖<b>Φ{fanD}</b></div>
     <div><i/>内外涵分隔直径<b>Φ{splitD}</b></div>
     <div><i/>末级电堆前端<b>Φ{(last.frontRo*2).toFixed(2)}</b></div>
     <div><i/>单边净宽<b>{width} mm</b></div>
    </div>
    <div className="bp-note">虚线为分隔参考圆，末级包覆外径 Φ{envelopeD} mm。</div>
  </div>
 </div>
}
