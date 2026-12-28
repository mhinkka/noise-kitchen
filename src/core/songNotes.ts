// The notes the song offers at a beat, those of its chord or of its key, and when along the song they change. For modules that make
// their own notes, such as QUANT.
import type { Harmony } from './chordFollow';
import { chordAt, chordPitches, CHORDS, chordsOfKey, makeChord } from './chords';
import { wrap } from './params';
import { keyAt, SCALES } from './scales';
import { playTimeOf, type Span } from './songTime';

/** What to take the notes from: the chord there, or the key there. */
export type NoteSource = 'chords' | 'key';

/** Notes of any octave, 0 (C) to 11 (B), in order and each once. */
const tidy = (notes: readonly number[]) => [...new Set(notes.map(n => wrap(n, 12)))].sort((a, b) => a - b);

/** The notes (0 for C to 11) of the song at a beat. Where there is no chord they are the key's; undefined without a key either. */
export function songNotesAt(h: Harmony, beat: number, from: NoteSource): readonly number[] | undefined {
  const c = from === 'chords' ? chordAt(h.chords, beat) : undefined, key = keyAt(h, beat);
  if (c && c.kind !== 'none') return tidy([...CHORDS[c.kind].notes.map(n => c.root + n), ...(c.bass === undefined ? [] : [c.bass])]);
  return key && tidy(SCALES[key.scale].notes.map(n => key.root + n));
}

/** How many voices a chord is given on a cable. */
export const CHORD_VOICES = 4;

/**
 * The chord at a beat as pitches to patch: its root, in the octave from C4, and then CHORD_VOICES notes from the bass up, the last one doubled where it
 * has fewer. Where there is no chord it is the first chord of the key, and C major without a key either.
 */
export function chordToPatch(h: Harmony, beat: number): readonly number[] {
  const here = chordAt(h.chords, beat), key = keyAt(h, beat), c = here && here.kind !== 'none' ? here : (key && chordsOfKey(key)[0]) ?? makeChord(0, 'maj');
  const notes = chordPitches(c).slice(0, CHORD_VOICES);
  return [60 + wrap(c.root, 12), ...Array.from({ length: CHORD_VOICES }, (_, i) => notes[Math.min(i, notes.length - 1)])];
}

/** The places in stretches of the song where the chord or the key may change, with the audio time each plays at: every change, and every jump of the playhead. */
export function notePlaces(spans: readonly Span[], { chords = [], keys = [] }: Harmony): { t: number; beat: number }[] {
  const beats = [...new Set([...chords, ...keys].map(c => c.beat))].sort((a, b) => a - b);
  return spans.flatMap((s, i) => [
    ...(i === 0 || s.jump ? [{ t: s.time, beat: s.from }] : []),
    ...beats.filter(b => b >= s.from && b < s.to).map(beat => ({ t: playTimeOf(s, beat), beat })),
  ]);
}
