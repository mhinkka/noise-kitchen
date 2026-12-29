// The panel of KIT (modules/kit.ts).
import { useEffect, useRef, useState } from 'react';
import { gmDrumName } from '../../core/generalMidi';
import { clamp, noteName } from '../../core/params';
import { keyLabel, useComputerKeys } from '../computerKeys';
import { useAudio, usePanel } from '../context';
import { drumTip } from '../drumTip';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../controls';
import { useLatest, useRaf } from '../hooks';
import { useLiveNotes } from '../liveNotes';
import { useMidiInput, useMidiTrouble } from '../midi';
import { padLine } from '../padLine';
import { usePanelPads } from '../usePads';
import { changedKnob } from '../../core/undoLabels';
import { type KitAudio, PAD_VEL, JACKS, OUTS } from '../../modules/kit';

/** The note of the computer key A: the C below the kick, so that Z / X keep to whole octaves. */
const BASE = 36, MIDI_C4 = 60;

/** The pads, row by row: a note, and its name in the few letters a pad has room for. */
const PADS: readonly (readonly [note: number, label: string])[] = [
  [36, 'Kick 1'], [35, 'Kick 2'], [38, 'Snare 1'], [40, 'Snare 2'], [37, 'Side stick'], [39, 'Clap'], [54, 'Tambourine'],
  [42, 'Hat closed'], [44, 'Hat pedal'], [46, 'Hat open'], [49, 'Crash 1'], [57, 'Crash 2'], [55, 'Splash'], [52, 'China'],
  [41, 'Tom 1'], [43, 'Tom 2'], [45, 'Tom 3'], [47, 'Tom 4'], [48, 'Tom 5'], [50, 'Tom 6'], [51, 'Ride 1'],
  [59, 'Ride 2'], [53, 'Bell'], [56, 'Cowbell'], [60, 'Bongo high'], [61, 'Bongo low'], [62, 'Conga mute'], [63, 'Conga high'],
  [64, 'Conga low'], [65, 'Timbale hi'], [66, 'Timbale lo'], [67, 'Agogo high'], [68, 'Agogo low'], [69, 'Cabasa'], [70, 'Maracas'],
  [75, 'Claves'], [76, 'Wood high'], [77, 'Wood low'], [73, 'Guiro short'], [74, 'Guiro long'], [78, 'Cuica mute'], [79, 'Cuica open'],
  [71, 'Whistle sh'], [72, 'Whistle lg'], [80, 'Triang mute'], [81, 'Triang open'], [58, 'Vibraslap'],
];

/** The notes of the pads. */
const DRUMS = PADS.map(([n]) => n);

/** The pads of every drum: a press plays one, and each lights up when it is struck, from wherever. Those that a pad of the MIDI controller plays are marked, and each has a line in the colour of such a pad. */
function Pads({ base, labelled, on, off }: { base: number; labelled: boolean; on(n: number): void; off(n: number): void }) {
  const audio = useAudio<KitAudio>(), pads = usePanelPads(DRUMS);
  const lights = useRef(new Map<number, HTMLElement>());
  /** The note each pointer holds. */
  const held = useRef(new Map<number, number>());
  const offRef = useLatest(off);
  useRaf(() => { const a = audio(); lights.current.forEach((el, n) => { el.style.opacity = String(a?.flash(n) ?? 0); }); });
  useEffect(() => {
    const up = (e: PointerEvent) => {
      const n = held.current.get(e.pointerId);
      if (n === undefined) return;
      held.current.delete(e.pointerId);
      offRef.current(n);
    };
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    return () => { removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
  }, [offRef]);
  return (
    <div className="kitpads" role="group" aria-label="Drums">
      {PADS.map(([n, label]) => {
        const key = labelled ? keyLabel(n - base) : undefined;
        return (
          <button key={n} aria-label={gmDrumName(n)} className={pads.has(n) ? 'on-pad' : undefined} style={padLine(n)} {...drumTip(n, key, pads.get(n))}
            onPointerDown={e => { if (e.button) return; held.current.set(e.pointerId, n); on(n); }}
            onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); on(n); off(n); } }}>
            <i ref={el => { if (el) lights.current.set(n, el); else lights.current.delete(n); }} />{label}
          </button>
        );
      })}
    </div>
  );
}

/** The panel of KIT. */
export default function KitPanel() {
  const { mod, a } = usePanel();
  const audio = useAudio<KitAudio>();
  // Played by a sequencer, it leaves the keyboards to that one, which they then run (decision 206). Its pads always play
  const takes = () => !a.engine.transport.leavesNotes(a.engineId(mod.id)), [left, setLeft] = useState(false);
  useRaf(() => setLeft(!takes()));
  const player = useLiveNotes(audio, ['keys', 'midi'], takes);
  const base = BASE + mod.params.oct * 12;
  const on = (n: number, vel = PAD_VEL) => player()?.noteOn(n, vel), off = (n: number) => audio()?.noteOff(n);
  useComputerKeys(base, n => { if (takes()) on(n); }, off, d => { if (!takes()) return; a.begin(changedKnob(mod, 'oct')); a.setParam(mod.id, 'oct', clamp(mod.params.oct + d, 0, 3)); }, () => takes() && !!audio()?.anyOutputPatched());
  const noMidi = useMidiTrouble() ?? undefined, midi = useMidiInput(d => {
    const cmd = d[0] & 0xf0;
    if (cmd === 0x90 && d[2] > 0) { if (takes()) on(d[1], d[2] / 127); }
    else if (cmd === 0x80 || cmd === 0x90) off(d[1]);
    else if (cmd === 0xb0 && (d[1] === 123 || d[1] === 120)) audio()?.allOff();
  });
  return <>
    <Knobs cols={6}>
      <K p="tune" size="sm" /><K p="decay" size="sm" /><K p="tone" size="sm" /><K p="level" size="sm" /><K p="drum" size="sm" /><K p="oct" size="sm" />
    </Knobs>
    <Pads base={base} labelled={!left} on={on} off={off} />
    <p className="hint" data-tip={left ? undefined : noMidi}>{left ? 'A sequencer plays this kit, so hold a key to run it. Click a pad to play one drum.' : <>Keys A–' play from {noteName(base - MIDI_C4)}, Z / X shift octave. {midi}</>}</p>
    <Grow />
    <PortRow>
      <Ins cols={7}>{JACKS.map(j => <J key={j} p={j} />)}</Ins>
      <Outs cols={6}>{OUTS.map(o => <J key={o} p={o} out />)}</Outs>
    </PortRow>
  </>;
}
