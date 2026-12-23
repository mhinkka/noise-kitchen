// The chord a click in the piano roll writes, in place of one note.
import { CHORD_KINDS, CHORDS, chordsOfKey, type ChordKind } from './chords';
import { MAX_PITCH, type SongKey } from './scales';

/** What a click writes: a note, the chord of the song's key that stands on it, or a chord of one kind. */
export type Stamp = 'off' | 'key' | Exclude<ChordKind, 'none'>;

/** What there is to choose from, in order. */
export const STAMPS: readonly { id: Stamp; label: string }[] = [
  { id: 'off', label: 'One note' }, { id: 'key', label: 'From the key' },
  ...CHORD_KINDS.flatMap(k => (k === 'none' ? [] : [{ id: k, label: CHORDS[k].label }])),
];

/** The pitches a click on one writes, from the root up. Without a key, 'key' writes one note. Those past the highest pitch are left out. */
export function stampPitches(pitch: number, stamp: Stamp, key?: SongKey): number[] {
  if (stamp === 'off' || (stamp === 'key' && !key)) return [pitch];
  let root = pitch, kind: ChordKind;
  if (stamp === 'key') {
    // Notes outside the key take the chord of the nearest root in it, the lower one where two are as near
    const near = chordsOfKey(key!).map(c => ({ c, by: ((c.root - pitch) % 12 + 18) % 12 - 6 })).sort((a, b) => Math.abs(a.by) - Math.abs(b.by) || a.by - b.by)
      .find(({ by }) => pitch + by >= 0 && pitch + by <= MAX_PITCH)!;
    root = pitch + near.by;
    kind = near.c.kind;
  } else kind = stamp;
  return CHORDS[kind].notes.map(n => root + n).filter(p => p <= MAX_PITCH);
}
