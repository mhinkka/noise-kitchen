// The panel of SVF (modules/svf.ts).
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../controls';

/** The panel of SVF. */
export default function SvfPanel() {
  return <>
    <Knobs cols={1}><K p="cutoff" size="lg" /></Knobs>
    <Knobs cols={2}><K p="res" /><K p="cv" /></Knobs>
    <Grow />
    <PortRow><Ins cols={2}><J p="in" /><J p="voct" /><J p="cut" /><J p="res" /></Ins><Outs cols={2}><J p="lp" out /><J p="bp" out /><J p="hp" out /><J p="notch" out /></Outs></PortRow>
  </>;
}
