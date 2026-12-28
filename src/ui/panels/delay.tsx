// The panel of DELAY (modules/delay.ts).
import { Grow, Ins, J, K, Knobs, Outs, T } from '../controls';

/** The panel of DELAY. */
export default function DelayPanel() {
  return <>
    <Knobs cols={1}><K p="time" size="lg" /><T p="fit" labels={['Song', 'Song']} /></Knobs>
    <Knobs><K p="fb" /><K p="mix" /></Knobs>
    <Grow />
    <Ins cols={1}><J p="in" /></Ins>
    <Outs cols={1}><J p="out" out /></Outs>
  </>;
}
