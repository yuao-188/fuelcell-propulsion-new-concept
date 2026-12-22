import type {State} from './design'

// The animation shows the intended routes at the travel limits. No mass
// fractions are inferred from the actuator positions or from a seat gap.
export function flowRouting(s:Pick<State,'firstGate'|'openings'>){
 const gates=[s.firstGate,...s.openings]
 const bypass=gates.map(stroke=>stroke>0)
 const onward=gates.map(stroke=>stroke<100)
 const returning=onward[0]
 const mixed=[returning,...onward]
 return {gates,bypass,onward,returning,mixed}
}
