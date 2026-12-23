// The panel of NOISE (modules/noise.ts).
import { Grow, J, K, Knobs, Outs } from '../controls';

/** The panel of NOISE. */
export default function NoisePanel() {
  return <>
    <Knobs cols={1}><K p="level" /></Knobs>
    <Grow />
    <Outs cols={1}><J p="white" out /><J p="pink" out /></Outs>
  </>;
}
