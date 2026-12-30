// The panel of KIT (modules/kit.ts).
import { useCallback, useEffect, useRef, useState } from 'react';
import { DRUMS_BY_KIND } from '../../core/drumKinds';
import { heardDrum } from '../../core/kitSounds';
import { clamp, noteName } from '../../core/params';
import { keyLabel, useComputerKeys } from '../computerKeys';
import { useAudio, usePanel } from '../context';
import { drumTip } from '../drumTip';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../controls';
import { useLatest, useRaf } from '../hooks';
import { useLiveNotes } from '../liveNotes';
import { useMidiInput, useMidiTrouble } from '../midi';
import { fileDrop } from '../fileDrop';
import { useShownKit } from '../kit/drumNames';
import { DrumSounds } from '../kit/drumSounds';
import { PAD_LABELS } from '../kit/kitPads';
import { PanelCog } from '../panelCog';
import { padLine } from '../padLine';
import { usePanelPads } from '../usePads';
import { changedKnob } from '../../core/undoLabels';
import type { KitSounds } from '../../core/types';
import { type KitAudio, PAD_VEL, JACKS, OUTS } from '../../modules/kit';

/** The note of the computer key A: the C below the kick, so that Z / X keep to whole octaves. */
const BASE = 36, MIDI_C4 = 60;

/** How long a drum chosen in the window is held, in seconds. */
const HEARD = 0.2;

/** The pads of every drum: a press plays one, and each lights up when it is struck, from wherever. Those that a pad of the MIDI controller plays are marked, and each has a line in the colour of such a pad. */
function Pads({ sounds, base, labelled, on, off, load }: { /** Those chosen for the drums. */ sounds?: KitSounds; /** Takes a file dropped on a drum. */ load(n: number, file: File): void; base: number; labelled: boolean; on(n: number): void; off(n: number): void }) {
  const audio = useAudio<KitAudio>(), pads = usePanelPads(DRUMS_BY_KIND), kit = useShownKit(sounds);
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
      {DRUMS_BY_KIND.map(n => {
        const key = labelled ? keyLabel(n - base) : undefined;
        return (
          <button key={n} aria-label={kit.name(n)} className={[pads.has(n) && 'on-pad', sounds?.[n] && 'changed', kit.missing(n) && 'missing'].filter(Boolean).join(' ') || undefined} style={padLine(n)} {...drumTip(n, key, pads.get(n), kit)} {...fileDrop(f => load(n, f))}
            onPointerDown={e => { if (e.button) return; held.current.set(e.pointerId, n); on(n); }}
            onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); on(n); off(n); } }}>
            <i ref={el => { if (el) lights.current.set(n, el); else lights.current.delete(n); }} />{sounds?.[n]?.sample && !kit.missing(n) ? kit.name(n) : PAD_LABELS[heardDrum(sounds, n)]}
          </button>
        );
      })}
    </div>
  );
}

/** The panel of KIT. */
export default function KitPanel() {
  const { mod, a, spec } = usePanel(), [open, setOpen] = useState(false), close = useCallback(() => setOpen(false), [setOpen]);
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
  /** Plays a drum for the window: not as playing, which would be recorded. */
  const hear = useCallback((n: number) => {
    const kit = a.engine.get<KitAudio>(a.engineId(mod.id));
    a.engine.resume();
    // A sample just chosen may still be loading
    void kit?.loaded.then(() => {
      kit.noteOn(n, PAD_VEL, undefined, 'preview');
      kit.noteOff(n, a.engine.ctx.currentTime + HEARD, 'preview');
    });
  }, [a, mod.id]);
  return <>
    <Knobs cols={6}>
      <K p="tune" size="sm" /><K p="decay" size="sm" /><K p="tone" size="sm" /><K p="level" size="sm" /><K p="drum" size="sm" /><K p="oct" size="sm" />
    </Knobs>
    <Pads sounds={mod.kit} base={base} labelled={!left} on={on} off={off} load={(n, f) => a.loadDrum(mod.id, n, f)} />
    <div className="kitrow"><p className="hint" data-tip={left ? undefined : noMidi}>{left ? 'A sequencer plays this kit, so hold a key to run it. Click a pad to play one drum.' : <>Keys A–' play from {noteName(base - MIDI_C4)}, Z / X shift octave. {midi}</>}</p><PanelCog label="Drum sounds" tip={spec.doc.extra?.sounds.text} onClick={() => setOpen(true)} /></div>
    {open && <DrumSounds hear={hear} onClose={close} />}
    <Grow />
    <PortRow>
      <Ins cols={7}>{JACKS.map(j => <J key={j} p={j} />)}</Ins>
      <Outs cols={6}>{OUTS.map(o => <J key={o} p={o} out />)}</Outs>
    </PortRow>
  </>;
}
