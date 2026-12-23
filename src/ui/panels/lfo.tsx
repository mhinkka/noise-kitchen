// The panel of LFO (modules/lfo.ts).
import { Grow, Ins, J, K, Knobs, Outs, T } from '../controls';

/** The panel of LFO. */
export default function LfoPanel() {
  return <>
    <Knobs><K p="rate" /><K p="amp" /></Knobs>
    <T p="ofst" labels={['Bipolar', 'Unipolar']} />
    <Grow />
    <Ins cols={1}><J p="reset" /></Ins>
    <Outs><J p="sin" out /><J p="tri" out /><J p="saw" out /><J p="sqr" out /></Outs>
  </>;
}
