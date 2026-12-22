// What a song does with its key: setting it, finding it from the notes, and moving the whole song to another. Drums are left alone
// everywhere here, as their notes name drums, not pitches.
import { hasAudio } from './audioClips';
import { transposeChord } from './chords';
import { wrap } from './params';
import { likelyKeys, MAX_PITCH, type SongKey } from './scales';
import { type Clip, type Song, type Track } from './song';
import { playsDrums, trackNotes } from './songPlayback';

/** The song in a key, or in none. Nothing sounds different. */
export const setSongKey = ({ key: _old, ...s }: Song, key?: SongKey): Song => (key ? { ...s, key } : s);

/** The tracks whose notes have a pitch. */
const pitched = (s: Song) => s.tracks.filter(t => !playsDrums(t.instrument));

/** The keys the song's notes fit best, the likeliest first; none without notes. */
export const likelySongKeys = (s: Song): SongKey[] =>
  likelyKeys(pitched(s).flatMap(t => trackNotes(s, t).map(n => ({ pitch: n.pitch, length: n.end - n.start }))));

/** How far a song can move down (below 0) and up, in semitones, with every note staying a MIDI note, and at most an octave. */
export function transposeRange(s: Song): { down: number; up: number } {
  let low = 12, high = MAX_PITCH - 12;
  for (const t of pitched(s)) for (const c of t.clips) for (const n of c.notes) { low = Math.min(low, n.pitch); high = Math.max(high, n.pitch); }
  return { down: -low, up: MAX_PITCH - high };
}

/** The song's key after moving some semitones, if it has one. */
export const movedKey = (key: SongKey | undefined, semis: number): SongKey | undefined => key && { ...key, root: wrap(key.root + semis, 12) };

/** The song moved some semitones: its key, its chords and every note but those of drums. It moves no further than transposeRange allows. */
export function transposeSong(s: Song, semis: number): Song {
  const { down, up } = transposeRange(s), by = Math.min(up, Math.max(down, Math.round(semis)));
  if (!by) return s;
  const moves = new Set<Track>(pitched(s)), key = movedKey(s.key, by);
  // What a clip follows from moves along, so that it is heard the same distance higher or lower
  const move = (c: Clip): Clip => (c.notes.length ? {
    ...c, notes: c.notes.map(n => ({ ...n, pitch: n.pitch + by })), ...(c.follow ? { follow: { ...c.follow, over: c.follow.over.map(x => transposeChord(x, by)) } } : {}),
  } : c);
  return { ...s, ...(key ? { key } : {}), ...(s.chords ? { chords: s.chords.map(c => transposeChord(c, by)) } : {}), tracks: s.tracks.map(t => (moves.has(t) && t.clips.length ? { ...t, clips: t.clips.map(move) } : t)) };
}

/** Whether the song has recordings, which cannot be transposed. */
export const hasRecordings = (s: Song) => s.tracks.some(t => hasAudio(t.clips));
