// The panel of CHORUS (modules/chorus.ts).
import { ModeButtons } from '../modeButtons';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../controls';
import { MODES } from '../../modules/chorus';

const MODE_DOCS = [
  'Chorus: two slightly delayed, gently wobbling copies of the sound, so one voice sounds like several playing together. Wide and lush on pads and strings.',
  'Flanger: a very short delay swept up and down, with feedback: the whooshing jet-plane sound. Strongest on bright sounds and drums.',
  'Phaser: six all-pass filters swept together, making moving notches in the spectrum: a swirling, liquid sound, classic on electric piano.',
];

/** The three modes as a row of buttons. */
const ModePicker = () => <ModeButtons p="mode" names={MODES} docs={MODE_DOCS} what="mode" className="fxmodes" />;

/** The panel of CHORUS. */
export default function ChorusPanel() {
  return <>
    <ModePicker />
    <Knobs><K p="rate" /><K p="depth" /><K p="fb" /><K p="mix" /></Knobs>
    <Grow />
    <PortRow><Ins><J p="l" /><J p="r" /></Ins><Outs><J p="outl" out /><J p="outr" out /></Outs></PortRow>
    <Ins cols={1}><J p="rate" /></Ins>
  </>;
}
