import {useState} from 'react'
import {X} from 'lucide-react'
import {installedX,gross,stages,short,long,net,collection,cruise} from './design'
import {channels,operatingPoint,point,returnLoss} from './balance'
import {mixerDims} from './mixer'

export const fmt=(m:number)=>m.toFixed(4)
const pct=(x:number)=>(100*x).toFixed(1)+'%'
export function Compare({close,initial,radius}:{radius:number,close:()=>void,initial:number}){
 const [tab,setTab]=useState(initial),[v,speed]=useState(100)
 const p=v===100&&radius===74?point:operatingPoint(v,25000,0,radius)
 return <div className="shade" onClick={close}><article role="dialog" aria-modal="true" aria-label="设计与校核" onClick={e=>e.stopPropagation()}>
 <div className="review-title"><h2>4B　交错锥环与双回流</h2><button aria-label="关闭" onClick={close}><X size={20}/></button></div>
 <div className="seq">{['几何与设计点','被动引射','热量与推力'].map((t,k)=><button key={t} aria-pressed={tab===k} onClick={()=>setTab(k)}>{t}</button>)}</div>
 {tab===0?<><h3>五级锥环　·　mm</h3>
 <table><thead><tr>{['级次','轴向起点','内径　前 → 后','外径　前 → 后','片数','毛功率 kW'].map(s=><th key={s}>{s}</th>)}</tr></thead>
 <tbody>{stages.map(s=><tr key={s.name}><td>{s.name}</td><td>{installedX(s.x)}</td><td>{2*s.ri} → {2*s.ri-24}</td><td>{2*s.ro} → {2*s.ro-24}</td><td>{s.n}</td><td>{s.power.toFixed(2)}</td></tr>)}</tbody></table>
 <p>每级轴长 80 mm，级间净距 160 mm。后一级进气唇口前伸到前级堆长的 54% 处。电堆周向共 1,676 片，每片有效区 110 × 70 mm，按 0.40 A/cm²、0.67 V 初选，堆端合计 {gross.toFixed(2)} kW。</p>
 <h3>掺混目标　·　kg/s</h3>
 <table><thead><tr>{['级次','新风','引入热气','入堆合计','供下一级','短回或汇流'].map(s=><th key={s}>{s}</th>)}</tr></thead><tbody>
 {stages.map(s=><tr key={s.name}><td>{s.name}</td>{[s.fresh,s.hot,s.total,s.send,s.vent].map((a,i)=><td key={i}>{a?fmt(a):'—'}</td>)}</tr>)}</tbody></table>
 <p>新风 −18.6 ℃，目标尾气 60 ℃。一级短回 {fmt(short)}，尾端长回 {fmt(long)}。总汇流 {fmt(collection)}，净排出 {fmt(net)} kg/s。各分项独立舍入。</p>
 <h3>单瓣净面积　·　mm²</h3>
 <p>由一级到五级，冷侧为 {stages.map((_,i)=>(mixerDims(i).cold*100/24).toFixed(2)).join(' / ')}，热侧为 {stages.map((_,i)=>(mixerDims(i).hot*100/24).toFixed(2)).join(' / ')}。每圈 24 瓣，径向峰谷差 16 mm。</p>
 </>:<>
 <div className="speed"><label htmlFor="flight">来流速度 <b>{v} m/s</b></label><input id="flight" type="range" min="60" max="120" step="5" value={v} onChange={e=>speed(Number(e.target.value))}/><button onClick={()=>speed(100)}>巡航点</button></div>
 {!p.valid?<p>当前工况未收敛，无法给出流量和温度。</p>:tab===1?<><h3>一级入口质量占比　·　设计与一维估算</h3>
 <div className="barRow">{[.5,.4,.1].map((f,i)=><span key={i} style={{flex:f}}>{pct(f)}</span>)}<b>设计</b></div>
 <div className="barRow">{[1-p.sf-p.lf,p.sf,p.lf].map((f,i)=><span key={i} style={{flex:f}}>{f>.065?pct(f):''}</span>)}<b>估算</b></div>
 <table><thead><tr>{['入口来源','目标 kg/s','估算 kg/s','占比','可用压差','状态'].map(q=><th key={q}>{q}</th>)}</tr></thead><tbody>
 {['外来新风','一级短回流','尾端长回流'].map((a,i)=>{const m=[p.rows[0].fresh,p.sr,p.lr][i];return <tr key={a}><td>{a}</td><td>{fmt([stages[0].fresh,short,long][i])}</td><td>{fmt(m)}</td><td>{pct(m/p.rows[0].total)}</td><td>{[p.supply-p.rows[0].ps,p.shortHead,p.longHead][i].toFixed(1)} Pa</td><td>{i?m>0?'导通':'止回':'引射'}</td></tr>})}</tbody></table>
 <p>总压以环境静压为零点。冷侧喷嘴前 {p.supply.toFixed(0)} Pa，一级吸口静压 {p.rows[0].ps.toFixed(0)} Pa。两路回流先进入公共吸气腔，腔内总压 {p.header.toFixed(0)} Pa。一级出口和尾端总腔分别为 {p.rows[0].out.toFixed(0)}、{p.tail.toFixed(0)} Pa。</p>
 <p>回流可用压差取源端总压减公共腔总压。止回阀开启压差暂取 12 Pa，低于该值时流量归零。按设计流量，扣除开启压差后，短、长支路还需克服的流阻分别为 {Math.round(returnLoss[0])} 和 {Math.round(p.branchLoss)} Pa，阻力随流量平方变化。</p>
 <h3>五级压力分布　·　Pa</h3>
 <table><thead><tr>{['级次','吸口静压','混合静压','布气总压','堆段损失','出口总压'].map(s=><th key={s}>{s}</th>)}</tr></thead><tbody>
 {p.rows.map((r,i)=><tr key={i}><td>{stages[i].name}</td>{[r.ps,r.mix,r.chamber,r.dp,r.out].map((a,k)=><td key={k}>{a.toFixed(1)}</td>)}</tr>)}</tbody></table>
 <details><summary>计算方法与假设</summary><p>联立五级等压引射、混合段动量方程、两路回流及五个出口的质量守恒。来流冲压回收 0.88，喷嘴效率 0.92，混合段损失系数 0.10，扩压静压恢复 0.60。冷热入口、混合段和孔内密度分别取 0.65、0.50、0.56、0.52 kg/m³。</p>
 <p>单孔 1 × 1 mm，斜长 80.9 mm，黏度 1.92 × 10⁻⁵ Pa·s。设计孔速 {channels(0).v.toFixed(2)} m/s，Re ≈ {channels(0).re.toFixed(0)}。按方孔层流 f = 56.91 / Re，进出口损失系数合计 3，孔道损失 {channels(0).loss.toFixed(0)} Pa。布集气另按设计流量时 95 Pa 估算。</p>
 <p>长短回流净通流率 85%，沿程系数 0.04，长 1.30 / 0.22 m，局部损失系数 4 / 3。级间热路损失系数取 0.25。二至五级汇流支路设计流量损失取 145 / 125 / 103 / 75 Pa。以取气唇半径 74 mm 为基准，开度变化按取气口一个动压头的差值折算附加阻力，不含差动引起的周向不均匀性。这些系数尚待试验标定。</p></details>
 </>:<>
 <h3>冷却回路　·　{v} m/s</h3>
 <table><thead><tr>{['级次','新风 kg/s','引入热气 kg/s','入口 ℃','出口 ℃','散热 kW'].map(s=><th key={s}>{s}</th>)}</tr></thead><tbody>
 {p.rows.map((r,i)=><tr key={i}><td>{stages[i].name}</td><td>{fmt(r.fresh)}</td><td>{fmt(r.hot)}</td><td>{p.ins[i].toFixed(1)}</td><td>{p.out[i].toFixed(1)}</td><td>{stages[i].heat.toFixed(2)}</td></tr>)}</tbody></table>
 <p>新风合计 {fmt(p.flow)} kg/s，尾端净排 {fmt(p.ex)} kg/s，净带走 {p.heatKW.toFixed(2)} kW。质量残差 {p.massError.toExponential(1)} kg/s，热量残差 {p.heatError.toExponential(1)} kW。</p>
 <p>按毛功率 {gross.toFixed(2)} kW、散热比 {cruise.reject} 计算，最高出口气温约 {p.peak.toFixed(1)} ℃。保持这组流量与散热比，按出口 60 ℃ 折算的对应的堆端毛功率为 {p.available.toFixed(2)} kW。</p>
 <h3>风扇与推进　·　一维估算</h3>
 <p>风扇轴功率假设 25 kW，风扇效率 83%，电机及驱动效率合计 94%。按初选毛功率，扣除驱动输入后余 {p.shaftMargin.toFixed(2)} kW，仍须供压气机和辅机使用。</p>
 <p>用叶尖和轮毂间环面积估算进气 {p.fanAir.toFixed(1)} kg/s。假设出口压力匹配，外圈速度 {p.drive.toFixed(1)} m/s，计入冷却排气动量后推力约 {Math.round(p.thrust)} N。该值未计机匣阻力、反应气抽取及真实风扇特性，装机净推力待核。</p>
 </>}
 <p className="foot">6000 m · 尾端取气唇内径 {radius*2} mm，外排气口保持固定。固定新风温度 −18.6 ℃ 和风扇轴功率 25 kW，按来流速度重算流量和压头。冷却气路按设计流量演示。气化器取热量及新增部件局部阻力尚未计入。</p>
 </>}
 </article></div>
}
