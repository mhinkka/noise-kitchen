// The panel of TRACK IN (modules/trackIn.ts).
import { useRef } from 'react';
import { usePanel, useAudio } from '../context';
import { Grow, J, K, Knobs, LabeledLed, Outs, T } from '../controls';
import { useRaf } from '../hooks';
import type { TrackInAudio } from '../../modules/trackIn';

/** The panel of TRACK IN. */
export default function TrackInPanel() {
  const audio = useAudio<TrackInAudio>();
  const { spec } = usePanel();
  const screen = useRef<HTMLDivElement>(null);
  useRaf(() => { if (screen.current) screen.current.textContent = audio()?.place() ?? ''; });
  return <>
    <div className="ddlscreen trkinscreen" ref={screen} data-tip-title="Position" data-tip={spec.doc.extra?.place.text} />
    <Knobs cols={3}>
      <LabeledLed label="Note" get={() => (audio()?.gateOpen() ? 1 : 0)} />
      <K p="rate" size="sm" />
      <K p="vib" size="sm" />
    </Knobs>
    <Knobs cols={1}><T p="v8" labels={['4 voices', '8 voices']} /></Knobs>
    <Grow />
    <Outs cols={5}>
      <J p="voct" out /><J p="gate" out /><J p="vel" out /><J p="bend" out /><J p="clk" out />
      <J p="pv" out /><J p="pg" out /><J p="pvel" out /><J p="mod" out /><J p="run" out />
      <J p="chord" out /><J p="root" out /><span /><span /><J p="reset" out />
    </Outs>
  </>;
}
