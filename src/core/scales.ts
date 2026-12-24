// The key of a song: a root and a scale. Which notes belong to it, the names they go by in it, moving notes along it, and finding the
// likeliest key of some notes. The key marks and suggests; it never changes what plays. See docs/harmony-plan.md.
import { clamp, NOTE_NAMES, wrap } from './params';

/** The highest MIDI note number. */
export const MAX_PITCH = 127;

/** A scale: its notes in semitones from the root. rel: where the root of the major scale lies that is written with the same sharps or flats. */
interface Scale { label: string; notes: readonly number[]; rel: number; minor: boolean }

/** The name a scale is kept by. */
export type ScaleId = 'major' | 'minor' | 'harmonic' | 'dorian' | 'mixolydian' | 'majorpenta' | 'minorpenta' | 'blues';

/** The scales a song may be in. */
export const SCALES: Record<ScaleId, Scale> = {
  major: { label: 'Major', notes: [0, 2, 4, 5, 7, 9, 11], rel: 0, minor: false },
  minor: { label: 'Minor', notes: [0, 2, 3, 5, 7, 8, 10], rel: 3, minor: true },
  harmonic: { label: 'Harmonic minor', notes: [0, 2, 3, 5, 7, 8, 11], rel: 3, minor: true },
  dorian: { label: 'Dorian', notes: [0, 2, 3, 5, 7, 9, 10], rel: 10, minor: true },
  mixolydian: { label: 'Mixolydian', notes: [0, 2, 4, 5, 7, 9, 10], rel: 5, minor: false },
  majorpenta: { label: 'Major pentatonic', notes: [0, 2, 4, 7, 9], rel: 0, minor: false },
  minorpenta: { label: 'Minor pentatonic', notes: [0, 3, 5, 7, 10], rel: 3, minor: true },
  blues: { label: 'Blues', notes: [0, 3, 5, 6, 7, 10], rel: 3, minor: true },
};
/** All of them, in the order they are listed. */
export const SCALE_IDS = Object.keys(SCALES) as ScaleId[];

/** The key of a song. root: 0 (C) to 11 (B). */
export interface SongKey { root: number; scale: ScaleId }

/** A change of the key along the song, from a beat on. */
export interface KeyChange extends SongKey { beat: number }
/** The keys of a song: the one it starts in, if any, and the changes after that, in order. */
export interface KeyMap { key?: SongKey; keys?: readonly KeyChange[] }
/** The most changes of key a song keeps. */
export const MAX_KEYS = 500;

/** The key that counts at a beat, if any. The same object each time. */
export function keyAt({ key, keys }: KeyMap, beat: number): SongKey | undefined {
  let now = key;
  if (keys) for (const k of keys) { if (k.beat > beat + 1e-6) break; now = k; }
  return now;
}

/** The keys between two beats, in order, each from a beat up to another; at least one, whose key may be none. */
export function keysWithin(m: KeyMap, from: number, to: number): { from: number; to: number; key?: SongKey }[] {
  const starts = [from, ...(m.keys ?? []).map(k => k.beat).filter(b => b > from + 1e-6 && b < to - 1e-6)];
  return starts.map((start, i) => ({ from: start, to: starts[i + 1] ?? to, key: keyAt(m, start) }));
}

/** A key without the beat it may start at. */
export const plainKey = ({ root, scale }: SongKey): SongKey => ({ root, scale });

/** Changes of key in order, the last of several on a beat, without those that change nothing. own: the key before them. */
export function tidyKeys(own: SongKey | undefined, keys: readonly KeyChange[]): KeyChange[] {
  const all = [...new Map(keys.map(k => [k.beat, k])).values()].sort((a, b) => a.beat - b.beat);
  return all.filter((k, i) => { const was = i ? all[i - 1] : own; return !was || was.root !== k.root || was.scale !== k.scale; });
}

/** Changes of key read back from storage. */
export const sanitizeKeys = (x: unknown, own: SongKey | undefined, last: number): KeyChange[] =>
  tidyKeys(own, (Array.isArray(x) ? x : []).flatMap((k: { beat?: unknown } | null) => {
    const key = sanitizeKey(k), beat = k?.beat;
    return key && typeof beat === 'number' && beat > 0 ? [{ beat: Math.min(beat, last), ...key }] : [];
  })).slice(0, MAX_KEYS);

/** Whether two keys have the same notes, as C major and A minor do. */
export const sameNotes = (a: SongKey, b: SongKey) => { const notes = (k: SongKey) => SCALES[k.scale].notes.map(n => (n + k.root) % 12).sort((x, y) => x - y).join(); return notes(a) === notes(b); };

/** A key read back from storage, or undefined if it is none. */
export function sanitizeKey(x: unknown): SongKey | undefined {
  const { root, scale } = (x ?? {}) as Partial<SongKey>;
  return typeof root === 'number' && Number.isInteger(root) && root >= 0 && root < 12 && typeof scale === 'string' && SCALE_IDS.includes(scale) ? { root, scale } : undefined;
}

// ---------------------------------------------------------------------------------------------------
// Names

const LETTERS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** The note (0 for C to 11) of a letter with a sharp or a flat, if any, written either way. */
export const noteOf = (letter: string, sign = '') => wrap(LETTERS[letter.toUpperCase()] + (!sign ? 0 : '#♯'.includes(sign) ? 1 : -1), 12);

const FLAT_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
/** The sharps of the major key on each note, or its flats below 0. */
const SHARPS = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5];

/** The sharps a key is written with, or its flats below 0. */
const sharpsOf = ({ root, scale }: SongKey) => SHARPS[(root + SCALES[scale].rel) % 12];

/** The name of a note (0 for C to 11) in a key, with a sharp or a flat as the key is written; with sharps where there is no key. */
export function noteInKey(note: number, key?: SongKey): string {
  // The raised seventh of a harmonic minor is written as a sharp also among flats: F♯ in G minor
  const flat = key && sharpsOf(key) < 0 && !(key.scale === 'harmonic' && note === wrap(key.root - 1, 12));
  return (flat ? FLAT_NAMES : NOTE_NAMES)[note];
}

/** The name of a pitch in a key, with its octave: "B♭3". C4 is 60. */
export const pitchName = (pitch: number, key?: SongKey) => noteInKey(wrap(pitch, 12), key) + (Math.floor(pitch / 12) - 1);

/** The name of a key: "B♭ major". */
export const keyName = (key: SongKey) => `${noteInKey(key.root, key)} ${SCALES[key.scale].label.toLowerCase()}`;

/** The key a name stands for, as keyName writes it, with # and b too, whatever the case: "Bb major", "f# harmonic minor"; undefined for any other text. */
export function parseKey(text: string): SongKey | undefined {
  const m = /^\s*([A-G])([#♯b♭]?)\s+(.+?)\s*$/i.exec(text), scale = m && SCALE_IDS.find(id => SCALES[id].label.toLowerCase() === m[3].toLowerCase());
  return scale ? { root: noteOf(m[1], m[2]), scale } : undefined;
}

/** How a MIDI file says a key: by its sharps, or flats below 0, and whether it is a minor one. */
export interface KeySignature { sharps: number; minor: boolean }

/** A key as a MIDI file says it, which knows only major and minor: the others are written with the right sharps or flats. */
export const signatureOf = (key: SongKey): KeySignature => ({ sharps: sharpsOf(key), minor: SCALES[key.scale].minor });

/** The key a MIDI file says it is in. */
export const keyOfSignature = ({ sharps, minor }: KeySignature): SongKey => ({ root: wrap(sharps * 7 + (minor ? 9 : 0), 12), scale: minor ? 'minor' : 'major' });

// ---------------------------------------------------------------------------------------------------
// Notes of a key

/** Whether a pitch belongs to a key. */
export const inKey = (key: SongKey, pitch: number) => SCALES[key.scale].notes.includes(wrap(pitch - key.root, 12));

/** The pitch of the key nearest to one: the lower of two as near. */
export function nearestInKey(key: SongKey, pitch: number): number {
  for (let d = 0; d < 12; d++) for (const p of [pitch - d, pitch + d]) if (p >= 0 && p <= MAX_PITCH && inKey(key, p)) return p;
  return pitch;
}

/** The step of the key a pitch is on, counted from the root in the lowest octave, and how many semitones above that step it is: 0 in the key. */
function stepOf(key: SongKey, pitch: number): { step: number; above: number } {
  const { notes } = SCALES[key.scale], from = pitch - key.root, within = wrap(from, 12);
  const i = notes.reduce((best, n, at) => (n <= within ? at : best), 0);
  return { step: Math.floor(from / 12) * notes.length + i, above: within - notes[i] };
}

/** How many steps of the key lie between two pitches. */
export const stepsBetween = (key: SongKey, from: number, to: number) => stepOf(key, to).step - stepOf(key, from).step;

/** A pitch moved along the key: a note of the key lands on one, and another keeps its distance from the note below it. May leave the range of MIDI. */
export function moveInKey(key: SongKey, pitch: number, steps: number): number {
  const { notes } = SCALES[key.scale], { step, above } = stepOf(key, pitch), to = step + steps;
  return key.root + Math.floor(to / notes.length) * 12 + notes[wrap(to, notes.length)] + above;
}

// ---------------------------------------------------------------------------------------------------
// Finding the key

/** How much each note, from the root up, is heard to belong to a major and a minor key (the profiles of Krumhansl and Kessler). */
const PROFILES: Partial<Record<ScaleId, readonly number[]>> = {
  major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
  minor: [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
};

/** How alike two rows of twelve numbers go up and down, −1 to 1. */
function likeness(a: readonly number[], b: readonly number[]): number {
  const mean = (x: readonly number[]) => x.reduce((s, v) => s + v, 0) / x.length, ma = mean(a), mb = mean(b);
  let top = 0, aa = 0, bb = 0;
  a.forEach((v, i) => { top += (v - ma) * (b[i] - mb); aa += (v - ma) ** 2; bb += (b[i] - mb) ** 2; });
  return aa && bb ? top / Math.sqrt(aa * bb) : 0;
}

/** The likeliest major and minor keys of some notes, the best first: none without notes. A long note counts for more, up to four beats. */
export function likelyKeys(notes: readonly { pitch: number; length: number }[], most = 3): SongKey[] {
  if (!notes.length) return [];
  const heard = Array<number>(12).fill(0);
  for (const n of notes) heard[wrap(n.pitch, 12)] += clamp(n.length, 0.1, 4);
  return (Object.entries(PROFILES) as [ScaleId, readonly number[]][])
    .flatMap(([scale, profile]) => heard.map((_, root) => ({ key: { root, scale }, fit: likeness(heard.map((_v, i) => heard[(i + root) % 12]), profile) })))
    .sort((a, b) => b.fit - a.fit).slice(0, most).map(x => x.key);
}
