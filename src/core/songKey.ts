// What a song does with its keys: setting them, finding them from the notes, and moving the song, or a part of it, to another. Drums are
// left alone everywhere here, as their notes name drums, not pitches. A song starts in Song.key; Song.keys change it along the way.
import { barAt, nearestBar } from './bars';
import { chordAt, transposeChord, type ChordChange } from './chords';
import { splitClips } from './clipCut';
import { changedApart, keepLinks } from './clipLinks';
import { everyTake, noteTakesIn } from './noteTakes';
import { wrap } from './params';
import { keyAt, likelyKeys, MAX_KEYS, MAX_PITCH, plainKey, tidyKeys, type KeyChange, type SongKey } from './scales';
import { allClips } from './slots';
import { type Clip, type Song, type Track } from './song';
import { playsDrums, trackNotes } from './songPlayback';

/** The song starting in a key, or in none. Nothing sounds different. Later changes stay. */
export const setSongKey = ({ key: _old, ...s }: Song, key?: SongKey): Song => withKeys(key ? { ...s, key: plainKey(key) } : s, s.keys ?? []);

/** The song with other changes of its key; without any, the field is left out, as in songs that never had one. */
function withKeys({ keys: _old, ...s }: Song, keys: readonly KeyChange[]): Song {
  const left = tidyKeys(s.key, keys).slice(0, MAX_KEYS);
  return left.length ? { ...s, keys: left } : s;
}

/** The song in another key from the bar a beat is in, up to the next change. In the first bar it is the key the song starts in that changes. Nothing sounds different. */
export function putKey(s: Song, beat: number, key: SongKey): Song {
  const { start } = barAt(s, beat);
  return start <= 0 ? setSongKey(s, key) : withKeys(s, [...(s.keys ?? []).filter(k => k.beat !== start), { ...plainKey(key), beat: start }]);
}

/** The song without the change of key at a beat: the key before it goes on. */
export const removeKey = (s: Song, beat: number): Song => (s.keys?.some(k => k.beat === beat) ? withKeys(s, s.keys.filter(k => k.beat !== beat)) : s);

/** The song with a change of key moved to the bar line nearest to another beat; there it takes the place of one that is there. */
export function moveKey(s: Song, from: number, to: number): Song {
  const k = s.keys?.find(x => x.beat === from), at = nearestBar(s, to);
  return !k || at <= 0 || at === from ? s : putKey(removeKey(s, from), at, k);
}

/** The beat a key lasts to that counts at a beat: that of the next change, or Infinity. */
export const keyEnd = (s: Song, beat: number): number => s.keys?.find(k => k.beat > beat)?.beat ?? Infinity;

/** The tracks whose notes have a pitch. */
const pitched = (s: Song) => s.tracks.filter(t => !playsDrums(t.instrument));

/** The keys that the notes starting in a stretch of the song fit best, the likeliest first; none without notes. */
export const likelySongKeys = (s: Song, from = 0, to = Infinity): SongKey[] =>
  likelyKeys(pitched(s).flatMap(t => trackNotes(s, t, from, to).map(n => ({ pitch: n.pitch, length: n.end - n.start }))));

const within = (c: Clip, from: number, to: number) => c.start < to && c.start + c.length > from;
/** A track's clips in a stretch of the song. Those to launch lie on no beat of it, so they go only with the whole song. */
const clipsWithin = (t: Track, from: number, to: number) => (from <= 0 && to === Infinity ? allClips(t) : t.clips.filter(c => within(c, from, to)));

/** How far a song, or a stretch of it, can move down (below 0) and up, in semitones, with every note staying a MIDI note, and at most an octave. */
export function transposeRange(s: Song, from = 0, to = Infinity): { down: number; up: number } {
  let low = 12, high = MAX_PITCH - 12;
  for (const t of pitched(s)) for (const c of clipsWithin(t, from, to)) for (const { notes } of noteTakesIn(c)) for (const n of notes) { low = Math.min(low, n.pitch); high = Math.max(high, n.pitch); }
  return { down: -low, up: MAX_PITCH - high };
}

/** A key after moving some semitones, if there is one. */
export const movedKey = (key: SongKey | undefined, semis: number): SongKey | undefined => key && { ...key, root: wrap(key.root + semis, 12) };

/** Changes that hold until the next, those from one beat up to another moved. at: what holds at a beat, now; the one at `to` goes on as it was. */
function movedBetween<T extends { beat: number }>(all: readonly T[], from: number, to: number, at: (beat: number) => T | undefined, move: (x: T) => T): T[] {
  const first = from > 0 ? at(from) : undefined, after = Number.isFinite(to) ? at(to) : undefined;
  return [
    ...all.filter(x => x.beat < from), ...(first ? [move({ ...first, beat: from })] : []), ...all.filter(x => x.beat >= from && x.beat < to && !(first && x.beat === from)).map(move),
    ...(after ? [{ ...after, beat: to }] : []), ...all.filter(x => x.beat > to),
  ];
}

/**
 * The song moved some semitones, or only from one beat up to another: its keys, its chords and every note but those of drums. It moves no
 * further than transposeRange allows. Clips that reach over an end of the stretch are split there.
 */
export function transposeSong(s: Song, semis: number, from = 0, to = Infinity): Song {
  const { down, up } = transposeRange(s, from, to), by = Math.min(up, Math.max(down, Math.round(semis)));
  if (!by) return s;
  const ids = (x: Song) => pitched(x).flatMap(t => t.clips.filter(c => c.kind === 'notes' && c.notes.length).map(c => c.id));
  let out = from > 0 ? splitClips(s, ids(s), from).song : s;
  if (Number.isFinite(to)) out = splitClips(out, ids(out), to).song;
  const inside = (c: Clip) => c.start >= from - 1e-6 && c.start < to - 1e-6;
  // What a clip follows from moves along, so that it is heard the same distance higher or lower
  const move = (c: Clip): Clip => ({
    ...c, notes: c.notes.map(n => ({ ...n, pitch: n.pitch + by })),
    ...(c.follow ? { follow: { ...c.follow, over: c.follow.over.map(x => transposeChord(x, by)), ...(c.follow.key ? { key: movedKey(c.follow.key, by) } : {}) } } : {}),
  });
  // Linked clips that are not moved, being elsewhere or on drums, go their own way from here on
  const moved = changedApart(out, new Map(pitched(out).flatMap(t => clipsWithin(t, from, to).filter(c => c.kind === 'notes' && inside(c)).map(c => [c, everyTake(c, move)] as const))));
  const { chords } = s, there = (beat: number): KeyChange | undefined => { const k = keyAt(s, beat); return k && { ...k, beat }; };
  const keys = movedBetween(s.keys ?? [], from, to, there, k => ({ ...k, ...movedKey(k, by)! }));
  const first = from > 0 ? s.key : movedKey(s.key, by);
  return withKeys(keepLinks(out, {
    ...moved, ...(first ? { key: first } : {}),
    ...(chords ? { chords: movedBetween<ChordChange>(chords, from, to, beat => { const c = chordAt(chords, beat); return c && { ...c, beat }; }, c => transposeChord(c, by)) } : {}),
  }), keys);
}

/** Whether the song has recordings that keep their pitch as it is transposed: all but those that follow its chords. */
export const hasRecordings = (s: Song) => s.tracks.some(t => allClips(t).some(c => c.audio && !c.audio.follow));
