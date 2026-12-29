// The panel of GATE (modules/gate.ts).
import { type GateAudio, MODES } from '../../modules/gate';
import { useAudio } from '../context';
import { Grow, Ins, J, K, Knobs, LabeledLed, Outs, PortRow } from '../controls';
import { ModeButtons } from '../modeButtons';

const MODE_DOCS = [
  'Keep: the gate is as long as the one that came, only later.',
  'Set: every gate is as long as Length says, however long the one that came was.',
  'Add: the gate ends later than the one that came, by Length.',
];

/** The panel of GATE. */
export default function GatePanel() {
  const audio = useAudio<GateAudio>();
  return <>
    <ModeButtons p="mode" names={MODES} docs={MODE_DOCS} what="mode" className="fxmodes" />
    <Knobs><K p="delay" /><K p="length" /></Knobs>
    <LabeledLed label="Out" get={() => audio()?.level() ?? 0} />
    <Grow />
    <Ins cols={1}><J p="gate" /></Ins>
    <PortRow><Outs><J p="out" out /><J p="end" out /></Outs></PortRow>
  </>;
}
