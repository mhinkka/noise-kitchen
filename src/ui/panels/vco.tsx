// The panel of VCO (modules/vco.ts).
import { Grow, Ins, J, K, Knobs, Outs } from '../controls';

/** The panel of VCO. */
export default function VcoPanel() {
  return <>
    <Knobs cols={1}><K p="freq" size="lg" /></Knobs>
    <Knobs cols={4}><K p="fine" size="sm" /><K p="fm" size="sm" /><K p="pw" size="sm" /><K p="pwm" size="sm" /></Knobs>
    <Grow />
    <Ins cols={4}><J p="voct" /><J p="fm" /><J p="pw" /><J p="sync" /></Ins>
    <Outs cols={4}><J p="sin" out /><J p="tri" out /><J p="saw" out /><J p="sqr" out /></Outs>
  </>;
}
