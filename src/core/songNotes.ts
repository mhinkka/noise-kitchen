// The notes the song offers at a beat, those of its chord or of its key, and when along the song they change. For modules that make
// their own notes, such as QUANT.
import type { Harmony } from './chordFollow';
import { chordAt, CHORDS, type ChordChange } from './chords';
import { wrap } from './params';
import { SCALES } from './scales';
import { playTimeOf, type Span } from './songTime';

/** What to take the notes from: the chord there, or the key all along. */
export type NoteSource = 'chords' | 'key';

/** Notes of any octave, 0 (C) to 11 (B), in order and each once. */
const tidy = (notes: readonly number[]) => [...new Set(notes.map(n => wrap(n, 12)))].sort((a, b) => a - b);

/** The notes (0 for C to 11) of the song at a beat. Where there is no chord they are the key's; undefined without a key either. */
export function songNotesAt({ chords, key }: Harmony, beat: number, from: NoteSource): readonly number[] | undefined {
  const c = from === 'chords' ? chordAt(chords, beat) : undefined;
  if (c && c.kind !== 'none') return tidy([...CHORDS[c.kind].notes.map(n => c.root + n), ...(c.bass === undefined ? [] : [c.bass])]);
  return key && tidy(SCALES[key.scale].notes.map(n => key.root + n));
}

/** The places in stretches of the song where the chord may change, with the audio time each plays at: every chord, and every jump of the playhead. */
export function chordPlaces(spans: readonly Span[], chords: readonly ChordChange[] = []): { t: number; beat: number }[] {
  return spans.flatMap((s, i) => [
    ...(i === 0 || s.jump ? [{ t: s.time, beat: s.from }] : []),
    ...chords.filter(c => c.beat >= s.from && c.beat < s.to).map(c => ({ t: playTimeOf(s, c.beat), beat: c.beat })),
  ]);
}
