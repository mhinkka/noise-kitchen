// The window of KIT that lists all its drums: what each plays, its own sound, that of another drum, an instrument or a sample, and its tuning, decay, volume and place.
// Every change is heard. The rules are in core/kitSounds.ts.
import { memo, useCallback, useEffect, useRef } from 'react';
import { DRUMS_BY_KIND } from '../../core/drumKinds';
import { DRUM_KNOBS, withDrumPlaying, withDrumSound, withOwnSound, type DrumSetting } from '../../core/kitSounds';
import { drumName } from '../../core/rollRows';
import type { DrumSound, KitSounds } from '../../core/types';
import { usePanel } from '../context';
import { drumNameTip } from '../drumTip';
import { fileDrop } from '../fileDrop';
import { useLatest } from '../hooks';
import { ZoneKnob } from '../multi/zoneKnob';
import { padColor } from '../padLine';
import { SmallDialog } from '../smallDialog';
import { useShownKit } from './drumNames';
import { drumPitch } from './drumPitch';
import { DrumPlays } from './drumPlays';
import { useDrumMaking, type DrumMaker } from './instrumentDrums';

/** What the knobs of a drum do, for their tooltips. */
const TIPS: Record<DrumSetting, string> = {
  tune: 'Tunes this drum up or down, by up to two octaves, on top of the Tune knob of the kit. Over the knob is the note it is heard at, for a drum that has a clear one. For an exact note, right-click the knob, or hold a finger on it, and type it, such as C2.',
  decay: 'How long this drum rings, on top of the Decay knob of the kit. A sample can only be made shorter.',
  gain: 'How loud this drum is beside the others.',
  pan: 'Moves this drum from its usual place, at 0%, to the left or the right.',
};
/** How long after a change the drum is heard, in milliseconds: once the sound has the change, and a knob has stopped for a moment. */
const HEAR_AFTER = 150;

/** Changes the sounds of the kit. label: of an undo step of its own; without one the change belongs to the step begun before. */
type Change = (fn: (kit: KitSounds | undefined) => KitSounds | undefined, label?: string) => void;

/** One drum. pitch: the note it is heard at with its Tune at 0, if it has one; plays: the name of the sound it has, if that is not its own; hear: plays it; pick: asks for a file for it; load: takes one; make: records an instrument for it, whose name is coming until it is there. */
const DrumRow = memo(function DrumRow({ note, pitch, sound, plays, coming, change, hear, pick, load, make }: {
  note: number; pitch?: number; sound?: DrumSound; plays?: string; coming?: string; change: Change; make(note: number, m: DrumMaker): void; hear(note: number): void; pick(note: number): void; load(note: number, file: File): void;
}) {
  // Only what changes this drum has it heard: hear is another function whenever the song changes, for all rows at once
  const name = drumName(note), before = useRef(sound), latest = useLatest(hear);
  useEffect(() => {
    if (before.current === sound || JSON.stringify(before.current) === JSON.stringify(sound)) return;
    const t = setTimeout(() => { before.current = sound; latest.current(note); }, HEAR_AFTER);
    return () => clearTimeout(t);
  }, [note, sound, latest]);
  return (
    <li className={sound ? 'changed' : undefined} {...fileDrop(f => load(note, f))}>
      <button className="dks-hear" aria-label={`Play ${name}`} onClick={() => hear(note)}>▶</button>
      <b {...drumNameTip(note)}><i className="pm-bar" style={{ background: padColor(note) }} />{name}</b>
      <DrumPlays note={note} sound={sound} label={coming ? `Recording ${coming}…` : plays ?? 'Its own sound'} onMake={m => make(note, m)} onFile={() => pick(note)} onChoose={(what, says) => change(k => withDrumPlaying(k, note, what), `${name} plays ${says}`)} />
      <div className="dks-knobs">
        {DRUM_KNOBS.map(pd => <ZoneKnob key={pd.id} pd={pd} value={sound?.[pd.id] ?? pd.def} tip={TIPS[pd.id]} undo={`Changed ${pd.label} of ${name}`} pitch={pd.id === 'tune' ? pitch : undefined} onChange={v => change(k => withDrumSound(k, note, { [pd.id]: v }))} />)}
      </div>
      <button className="dks-reset" disabled={!sound} aria-label={`Reset ${name}`} title="Its own sound again, with the usual settings" onClick={() => change(k => withOwnSound(k, note), `Reset ${name}`)}>Reset</button>
    </li>
  );
});

/** The window. hear: plays a drum for a moment. */
export function DrumSounds({ hear, onClose }: { hear(note: number): void; onClose(): void }) {
  const { mod, a } = usePanel(), { kit } = mod, change = useCallback<Change>((fn, label) => a.changeKit(mod.id, fn, label), [a, mod.id]);
  const { name, missing } = useShownKit(kit), input = useRef<HTMLInputElement>(null), wants = useRef(0);
  const load = useCallback((note: number, file: File) => a.loadDrum(mod.id, note, file), [a, mod.id]);
  const pick = useCallback((note: number) => { wants.current = note; input.current?.click(); }, []);
  const { working, make } = useDrumMaking(useCallback((n, what, says) => change(k => withDrumPlaying(k, n, what), `${drumName(n)} plays ${says}`), [change]));
  const plays = (n: number) => (missing(n) ? 'Missing sample' : kit?.[n]?.sample || kit?.[n]?.drum !== undefined ? name(n) : undefined), lost = DRUMS_BY_KIND.filter(missing).length;
  return (
    <SmallDialog id="dks-title" title="Drum sounds" className="dks" onCancel={onClose} resizable={{ w: 320, h: 300 }} buttons={<>
      <button disabled={!kit} onClick={() => change(() => undefined, 'Reset all drums')} title="Every drum has its own sound again, with the usual settings">Reset all</button>
      <button className="primary" onClick={onClose}>Close</button>
    </>}>
      <p className="empty">Each drum can play the sound of another, one note of an instrument, or a sample: choose one, or drop an audio file on the drum. Its note stays the same, so the hits in your clips do too.
        {!!lost && ` ${lost === 1 ? 'One sample is' : `${lost} samples are`} not in this browser: ${lost === 1 ? 'that drum has its' : 'those drums have their'} own sound until you load ${lost === 1 ? 'it' : 'them'} again.`}</p>
      <input ref={input} type="file" hidden accept="audio/*,.wav,.mp3,.ogg,.flac,.aif,.aiff,.m4a" aria-label="Load a sound file" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) load(wants.current, f); }} />
      <ul className="dks-list">{DRUMS_BY_KIND.map(n => <DrumRow key={n} note={n} pitch={drumPitch(kit, n, mod.params.tune, missing(n))} sound={kit?.[n]} plays={plays(n)} coming={working.get(n)} make={make} change={change} hear={hear} pick={pick} load={load} />)}</ul>
    </SmallDialog>
  );
}
