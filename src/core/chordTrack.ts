// The chords along a song: putting, moving, removing and finding them, and notes made of them. The song's sound does not follow
// them by itself. core/chords.ts holds what chords are; core/tempo.ts does the same for tempos.
import { chordAt, chordPitches, MAX_CHORDS, type Chord, type ChordChange } from './chords';
import { writtenOver } from './chordFollow';
import { isOn } from './groups';
import { isEffectTrack } from './sends';
import { lastBarEnd, makeClip, type Clip, type Note, type Song, type Track } from './song';
import { playsDrums, playsSeveral } from './songPlayback';
import { barAt, barsAfter } from './bars';

/** The song with other chords; without any, the field is left out. */
function withChords({ chords: _old, ...s }: Song, chords: readonly ChordChange[]): Song {
  return chords.length ? { ...s, chords: [...chords].sort((a, b) => a.beat - b.beat).slice(0, MAX_CHORDS) } : s;
}

/** The song with a chord from a beat on, in place of one that starts there already. */
export const putChord = (s: Song, beat: number, { root, kind, bass }: Chord): Song =>
  withChords(s, [...(s.chords ?? []).filter(c => c.beat !== beat), { beat, root, kind, ...(bass === undefined ? {} : { bass }) }]);

/** The song without the chord that starts at a beat: the one before it goes on. */
export const removeChord = (s: Song, beat: number): Song =>
  (s.chords?.some(c => c.beat === beat) ? withChords(s, s.chords.filter(c => c.beat !== beat)) : s);

/** The song with a chord starting at another beat, where it takes the place of one that starts there. */
export function shiftChord(s: Song, from: number, to: number): Song {
  const c = s.chords?.find(x => x.beat === from);
  return !c || to < 0 || to === from ? s : putChord(removeChord(s, from), to, c);
}

/** The chords with the beats where they end. The last goes on to the end of the song, and of its own bar at least. */
export function chordSpans(s: Song): (ChordChange & { end: number })[] {
  const { chords = [] } = s;
  return chords.map((c, i) => ({ ...c, end: chords[i + 1]?.beat ?? Math.max(lastBarEnd(s) ?? 0, barAt(s, c.beat).end) }));
}

/** Where the chord is that a press on a beat of the row means: the one that started in that bar, or else the start of the bar, for a new one. */
export function chordPlace(s: Song, beat: number): number {
  const bar = barAt(s, beat).start, there = chordAt(s.chords, beat);
  return there && there.beat >= bar ? there.beat : bar;
}

/** A chord and how long it lasts: in beats, or in bars of the song, which need not all be as long. */
export type TimedChord = { chord: Chord; length: number } | { chord: Chord; bars: number };

/** Where a chord that starts at a beat ends. */
const endOf = (s: Song, beat: number, c: TimedChord) => ('bars' in c ? barsAfter(s, beat, c.bars) : beat + c.length);

/** The song with chords from a beat on, each for its length, in place of those there. toEnd: over and over to the end of the song. */
export function putTimedChords(s: Song, from: number, chords: readonly TimedChord[], toEnd = false): Song {
  const once = chords.reduce((beat, c) => endOf(s, beat, c), from), end = toEnd ? Math.max(once, lastBarEnd(s) ?? 0) : once, added: ChordChange[] = [];
  for (let beat = from, i = 0; chords.length && beat < end - 1e-9 && added.length < MAX_CHORDS; i++) {
    const next = chords[i % chords.length];
    added.push({ ...next.chord, beat });
    beat = endOf(s, beat, next);
  }
  return withChords(s, [...(s.chords ?? []).filter(c => c.beat < from || c.beat >= end), ...added]);
}

/** The song with chords from a beat on, one to a bar (see putTimedChords). */
export const putChords = (s: Song, from: number, chords: readonly Chord[], toEnd = false): Song =>
  putTimedChords(s, from, chords.map(chord => ({ chord, bars: 1 })), toEnd);

/** The song without chords from a beat on. */
export const clearChords = (s: Song, from: number): Song => withChords(s, (s.chords ?? []).filter(c => c.beat < from));

/** Whether a track can play chords: not one of drums, nor of effects. */
export const canPlayChords = (t: Track) => !t.isGroup && !isEffectTrack(t) && !playsDrums(t.instrument);

/** The track that lets chords be heard: this one, or else the first, that sounds several notes at once; without any, one that can play notes at all. */
export function chordTrackOf(s: Song, id: string): Track | undefined {
  const all = [...s.tracks.filter(t => t.id === id), ...s.tracks].filter(t => isOn(s, t) && canPlayChords(t));
  return all.find(t => playsSeveral(t.instrument)) ?? all[0];
}

/** How hard the notes made of chords are played. */
export const CHORD_VEL = 0.7;

/** A clip that plays the song's chords as held notes, and follows them from then on; undefined if there are none. */
export function clipOfChords(s: Song): Clip | undefined {
  const spans = chordSpans(s).filter(c => c.kind !== 'none');
  if (!spans.length) return undefined;
  const start = spans[0].beat;
  const notes = spans.flatMap(c => chordPitches(c).map((pitch): Note => ({ pitch, start: c.beat - start, length: c.end - c.beat, vel: CHORD_VEL })));
  const clip = makeClip(start, spans[spans.length - 1].end - start, notes);
  return { ...clip, follow: writtenOver(clip, 'shape', s) };
}
