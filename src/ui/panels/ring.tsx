// The panel of RING (modules/ring.ts).
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../controls';

/** The panel of RING. */
export default function RingPanel() {
  return <>
    <Knobs cols={1}><K p="mix" size="lg" /><K p="offset" /></Knobs>
    <Grow />
    <PortRow><Ins cols={1}><J p="a" /><J p="b" /></Ins><Outs cols={1}><J p="out" out /></Outs></PortRow>
  </>;
}
