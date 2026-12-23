// The panel of FOLD (modules/fold.ts).
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../controls';

/** The panel of FOLD. */
export default function FoldPanel() {
  return <>
    <Knobs><K p="fold" size="lg" /><K p="bias" /></Knobs>
    <Knobs cols={3}><K p="drive" size="sm" /><K p="bits" size="sm" /><K p="rate" size="sm" /></Knobs>
    <Knobs cols={1}><K p="cvamt" size="sm" /></Knobs>
    <Grow />
    <PortRow><Ins><J p="in" /><J p="cv" /></Ins><Outs cols={1}><J p="out" out /></Outs></PortRow>
  </>;
}
