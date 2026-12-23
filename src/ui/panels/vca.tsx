// The panel of VCA (modules/vca.ts).
import { Grow, Ins, J, K, Knobs, Outs } from '../controls';

/** The panel of VCA. */
export default function VcaPanel() {
  return <>
    <Knobs cols={1}><K p="level" /></Knobs>
    <Grow />
    <Ins cols={1}><J p="in" /><J p="cv" /></Ins>
    <Outs cols={1}><J p="out" out /></Outs>
  </>;
}
