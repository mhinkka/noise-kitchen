// The panel of KEYS (modules/keys.ts).
import { useState } from 'react';
import { keyLabel, useComputerKeys } from '../computerKeys';
import { useLiveNotes } from '../liveNotes';
import { useMidiInput, useMidiTrouble } from '../midi';
import { clamp } from '../../core/params';
import { usePanel, useAudio } from '../context';
import { Grow, J, K, Knobs, LabeledLed, Outs, T } from '../controls';
import { useKeyboardThere } from '../keyboardThere';
import { KEYS_SPAN, PianoKeys } from '../pianoKeys';
import { usePointerKeys } from '../pointerKeys';
import { soundOn } from '../soundOn';
import { useSoundingPitches } from '../soundingPitches';
import { VirtualJacks } from '../virtualJacks';
import { changedKnob } from '../../core/undoLabels';
import { type KeysAudio, MIDI_C4 } from '../../modules/keys';

/** The panel of KEYS. */
export default function KeysPanel() {
  const { mod, spec, a } = usePanel();
  const audio = useAudio<KeysAudio>(), keyboard = useKeyboardThere();
  const player = useLiveNotes(audio, ['keys', 'midi']);
  const [down, setDown] = useState<Set<number>>(new Set());
  const base = MIDI_C4 + mod.params.oct * 12;
  // Also the notes a track or the piano roll plays on it
  const sounding = useSoundingPitches(() => audio()?.pitchesNow() ?? []), isDown = (n: number) => down.has(n) || sounding.has(n);
  const beyond = (past: (n: number) => boolean) => [...down, ...sounding].some(past);

  const on = (n: number, vel = 0.8) => { player()?.noteOn(n, vel); setDown(s => new Set(s).add(n)); };
  const off = (n: number) => { audio()?.noteOff(n); setDown(s => { const c = new Set(s); c.delete(n); return c; }); };

  useComputerKeys(base, on, off, d => { a.begin(changedKnob(mod, 'oct')); a.setParam(mod.id, 'oct', clamp(mod.params.oct + d, -3, 3)); }, () => !!audio()?.anyOutputPatched());
  const noMidi = useMidiTrouble() ?? undefined, midi = useMidiInput(d => {
    const cmd = d[0] & 0xf0;
    if (audio()?.wheels(d)) return;
    if (cmd === 0x90 && d[2] > 0) on(d[1], d[2] / 127);
    else if (cmd === 0x80 || (cmd === 0x90 && d[2] === 0)) off(d[1]);
    else if (cmd === 0xb0 && d[1] === 64) player()?.sustain(d[2] >= 64);
    else if (cmd === 0xb0 && (d[1] === 123 || d[1] === 120)) { audio()?.allOff(); setDown(new Set()); }
  });

  const pointer = usePointerKeys({ on, off, press: () => soundOn(a.engine) });

  return <>
    <Knobs cols={6}>
      <K p="oct" size="sm" />
      <K p="glide" size="sm" />
      <K p="vib" size="sm" />
      <T p="poly" labels={['Mono', 'Poly']} />
      <T p="v8" labels={['4 voices', '8 voices']} />
      <LabeledLed label="Gate" get={() => (audio()?.gateOpen() ? 1 : 0)} />
    </Knobs>
    <PianoKeys base={base} isDown={isDown} letter={n => keyLabel(n - base)} handlers={pointer} tip={{ 'data-tip': spec.doc.usage[1], 'data-tip-title': 'Keyboard' }}>
      {beyond(n => n < base) && <span className="kb-past" aria-label="Notes sound below these keys" />}
      {beyond(n => n > base + KEYS_SPAN) && <span className="kb-past up" aria-label="Notes sound above these keys" />}
    </PianoKeys>
    <p className="hint" data-tip={noMidi}>{keyboard && 'Keys A–\' play, W E T Y U O P are sharps, Z / X shift octave. '}{midi}</p>
    <Grow />
    <VirtualJacks kind="notes" />
    <Outs cols={14}>
      <J p="pv" out /><J p="pg" out /><J p="pvel" out />
      <J p="voct" out /><J p="gate" out /><J p="vel" out />
      <J p="v2" out /><J p="g2" out /><J p="v3" out /><J p="g3" out /><J p="v4" out /><J p="g4" out />
      <J p="bend" out /><J p="mod" out />
    </Outs>
  </>;
}
