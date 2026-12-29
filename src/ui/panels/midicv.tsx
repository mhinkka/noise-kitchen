// The panel of MIDI-CV (modules/midicv.ts).
import { usePanel, useAudio } from '../context';
import { Grow, J, K, Knobs, Led, Outs, T } from '../controls';
import { useLiveNotes } from '../liveNotes';
import { useMidiInput, useMidiTrouble } from '../midi';
import { VirtualJacks } from '../virtualJacks';
import { type MidiCvAudio, VOICES } from '../../modules/midicv';

/** The panel of MIDI-CV. */
export default function MidiCvPanel() {
  const audio = useAudio<MidiCvAudio>();
  const { mod } = usePanel();
  const player = useLiveNotes(audio, ['midi']);
  const noMidi = useMidiTrouble(), status = useMidiInput(d => player()?.midi(d));
  const told = `${status}${mod.params.poly < 0.5 ? ' · Mono: voice 1' : ''}`;
  return <>
    <Knobs cols={4}>
      <T p="poly" labels={['Mono', 'Poly']} />
      <K p="ch" size="sm" />
      <K p="range" size="sm" />
      <K p="vib" size="sm" />
    </Knobs>
    <div className="ledrow midileds">
      <span role="group" aria-label="Voices playing">{VOICES.map(v => <Led key={v} color="var(--on)" get={() => (audio()?.isOn(v - 1) ? 1 : 0)} />)}</span>
      <p className="hint" data-tip={noMidi ?? told}>{told}</p>
    </div>
    <Grow />
    <VirtualJacks kind="notes" />
    {/* One row per kind: the four voices, then their polyphonic jack */}
    <Outs cols={5}>
      {VOICES.map(v => <J key={'v' + v} p={'v' + v} out />)}<J p="pv" out />
      {VOICES.map(v => <J key={'g' + v} p={'g' + v} out />)}<J p="pg" out />
      {VOICES.map(v => <J key={'vel' + v} p={'vel' + v} out />)}<J p="pvel" out />
      <J p="bend" out /><J p="mod" out /><J p="pres" out />
    </Outs>
  </>;
}
