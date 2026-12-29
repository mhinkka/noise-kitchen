// The panel of PITCH (modules/pitch.ts).
import { Grow, Ins, J, K, Knobs, Outs } from '../controls';

/** The panel of PITCH. */
export default function PitchPanel() {
  return <>
    <Knobs cols={1}><K p="semi" size="lg" /></Knobs>
    <Knobs cols={3}><K p="fine" size="sm" /><K p="window" size="sm" /><K p="mix" size="sm" /></Knobs>
    <Grow />
    <Ins cols={3}><J p="l" /><J p="r" /><J p="voct" /></Ins>
    <Outs><J p="outl" out /><J p="outr" out /></Outs>
  </>;
}
