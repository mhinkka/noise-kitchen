// The panel of CHORUS (modules/chorus.ts).
import { usePanel } from '../context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../controls';
import { changedKnob } from '../../core/undoLabels';
import { MODES } from '../../modules/chorus';

const MODE_DOCS = [
  'Chorus: two slightly delayed, gently wobbling copies of the sound, so one voice sounds like several playing together. Wide and lush on pads and strings.',
  'Flanger: a very short delay swept up and down, with feedback: the whooshing jet-plane sound. Strongest on bright sounds and drums.',
  'Phaser: six all-pass filters swept together, making moving notches in the spectrum: a swirling, liquid sound, classic on electric piano.',
];

/** The three modes as a row of buttons. */
function ModePicker() {
  const { mod, spec, a } = usePanel();
  const current = Math.round(mod.params.mode ?? 0);
  return (
    <div className="models fxmodes" role="radiogroup" aria-label="CHORUS mode">
      {MODES.map((name, i) => (
        <button key={name} role="radio" aria-checked={i === current} className={'model' + (i === current ? ' on' : '')}
          data-tip-title={`${spec.def.name} mode: ${name}`} data-tip={MODE_DOCS[i]}
          onClick={() => { a.begin(changedKnob(mod, 'mode')); a.setParam(mod.id, 'mode', i); }}>{name}</button>
      ))}
    </div>
  );
}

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
