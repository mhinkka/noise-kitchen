// What each drum of a KIT plays instead of its own sound, and how: that of another drum or a sample, and its own tuning, decay, volume and place. Kept with the module
// (ModuleState.kit), as it changes what is heard; how a kit is laid out for the hand is in drumLayout.ts. The sound is made in audio/kitDsp.ts. See decision 233.
import { bip, clamp, param } from './params';
import { drumName, isDrum } from './rollRows';
import { levels, SubPath } from './subPath';
import type { DrumSound, KitSounds, ModuleState, ParamDef, Patch } from './types';

/** A setting of a drum that is a number. */
export type DrumSetting = Exclude<keyof DrumSound, 'drum' | 'sample' | 'made'>;
/** What a drum plays, without how. */
export type DrumPlays = Pick<DrumSound, 'drum' | 'sample' | 'made'>;

/** The instrument a sample was made from, read back. */
function sanitizeMade(x: unknown): DrumSound['made'] {
  const { name, pitch, own } = (x ?? {}) as Record<string, unknown>;
  return typeof name === 'string' && name && typeof pitch === 'number' && Number.isInteger(pitch) && pitch >= 0 && pitch <= 127 ? { name: name.slice(0, 200), pitch, ...(own === true ? { own } : {}) } : undefined;
}

/** The knobs of a drum, tuned by whole semitones by hand, and between them for a note that was typed. The usual values are those of the kit as it was made. They work on top of the knobs of the whole kit. */
export const DRUM_KNOBS: readonly (ParamDef & { id: DrumSetting })[] = [
  { ...param('tune', 'Tune', -24, 24, 0, { step: 1, fmt: v => `${v > 0 ? '+' : ''}${+v.toFixed(2)} st` }), id: 'tune' },
  { ...param('decay', 'Decay', 0.25, 4, 1, { exp: true, fmt: v => `×${v.toFixed(2)}` }), id: 'decay' },
  { ...param('gain', 'Volume', 0, 2, 1), id: 'gain' },
  { ...param('pan', 'Pan', -1, 1, 0, { fmt: bip }), id: 'pan' },
];

/** The sounds of a kit read back from a file, link or storage, or just changed: only drums that differ from the usual, and only what differs. undefined for none. */
export function sanitizeKit(x: unknown): KitSounds | undefined {
  if (!x || typeof x !== 'object') return undefined;
  const kept = Object.entries(x as Record<string, unknown>).flatMap(([key, given]): [number, DrumSound][] => {
    const note = Number(key), of = (given ?? {}) as Record<string, unknown>;
    if (!isDrum(note) || !Number.isInteger(note)) return [];
    const sound: DrumSound = {}, { drum, sample } = of;
    if (typeof sample === 'string' && sample) {
      const made = sanitizeMade(of.made);
      Object.assign(sound, { sample: sample.slice(0, 80), ...(made ? { made } : {}) });
    }
    else if (typeof drum === 'number' && Number.isInteger(drum) && isDrum(drum) && drum !== note) sound.drum = drum;
    for (const { id, min, max, def } of DRUM_KNOBS) {
      const v = of[id];
      if (typeof v === 'number' && Number.isFinite(v) && v !== def) sound[id] = clamp(v, min, max);
    }
    return Object.keys(sound).length ? [[note, sound]] : [];
  });
  return kept.length ? Object.fromEntries(kept) : undefined;
}

/** The sounds with something changed for one drum; what is undefined goes back to the usual. */
export const withDrumSound = (kit: KitSounds | undefined, note: number, change: DrumSound): KitSounds | undefined => sanitizeKit({ ...kit, [note]: { ...kit?.[note], ...change } });

/** The sounds with one drum as it was made. */
export const withOwnSound = (kit: KitSounds | undefined, note: number): KitSounds | undefined => sanitizeKit({ ...kit, [note]: undefined });

/** The sounds with another sound for one drum: that of a drum, its own for its own note, or a sample. How it is played stays. */
export const withDrumPlaying = (kit: KitSounds | undefined, note: number, plays: DrumPlays) => withDrumSound(kit, note, { drum: undefined, sample: undefined, made: undefined, ...plays });

/** Tells the name of a sample, or undefined for one that is not in this browser. */
export type NameOfSample = (id: string) => string | undefined;

/** The note whose drum is heard for a note. One whose sample is missing has its own sound. */
export const heardDrum = (kit: KitSounds | undefined, note: number): number => kit?.[note]?.drum ?? note;

/** What a note plays on a kit, in words: the sound that is heard. */
export function soundName(kit: KitSounds | undefined, note: number, nameOf?: NameOfSample): string {
  const sample = kit?.[note]?.sample;
  return (sample && nameOf?.(sample)) || drumName(heardDrum(kit, note));
}

/** A KIT in an instrument: the way to it and its id there, and the sounds chosen for it. */
export interface KitPlace { path: SubPath; id: string; sounds?: KitSounds }

/** The KIT of an instrument, also inside a sub-patch, or undefined where there is none, or several, of which no one can be meant. */
export function kitIn(p: Patch): KitPlace | undefined {
  const kits = levels(p).flatMap(({ patch, path }) => patch.modules.filter(m => m.type === 'kit').map(m => ({ path, id: m.id, sounds: m.kit })));
  return kits.length === 1 ? kits[0] : undefined;
}

/** A module with its sounds changed. */
function changed(m: ModuleState, fn: (kit: KitSounds | undefined) => KitSounds | undefined): ModuleState {
  const { kit: old, ...rest } = m, kit = fn(old);
  return kit ? { ...rest, kit } : rest;
}

/** The patch with the sounds of its KIT `id` changed. */
export const withKit = (p: Patch, id: string, fn: (kit: KitSounds | undefined) => KitSounds | undefined): Patch =>
  ({ ...p, modules: p.modules.map(m => (m.id === id ? changed(m, fn) : m)) });
