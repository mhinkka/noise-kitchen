// The panel of XFADE (modules/xfade.ts).
import { Grow, Ins, J, K, Knobs, Outs, PortRow, T } from '../controls';

/** The panel of XFADE. */
export default function XfadePanel() {
  return <>
    <Knobs><K p="fade" /><K p="pan" /></Knobs>
    <T p="lin" labels={['Even', 'Straight']} />
    <Grow />
    <Ins cols={3}><J p="a" /><J p="b" /><J p="fcv" /></Ins>
    <PortRow><Ins><J p="in" /><J p="pcv" /></Ins><Outs cols={1}><J p="out" out /></Outs></PortRow>
    <Outs><J p="l" out /><J p="r" out /></Outs>
  </>;
}
