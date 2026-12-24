// The rules for editing the notes of a clip, as the piano roll does: moving, resizing, copying and lining them
// up. Notes have no ids: a song never changes a note in place, so a note is known by being the same object.
// Starts are in beats from the start of the clip, where a note may also lie outside it (see Clip).
import { withLane, type LaneKind, type LanePoint } from './lanes';
import { clamp } from './params';
import { MAX_PITCH, moveInKey, nearestInKey, type SongKey } from './scales';
import { MIN_LENGTH, putClip, type Clip, type Note, type Song } from './song';
import { heardClip } from './songPlayback';
import { placedClips, snapTo, stepEnd, type Grid } from './timeline';

/** Rounds away the crumbs that moving note starts back and forth leaves. */
const tidy = (beat: number) => Math.round(beat * 1e6) / 1e6;

/** How many beats of a clip's notes are played: one round of a repeating clip, or else all of the clip. */
export const playedBeats = (c: Clip) => Math.min(c.loop ?? c.length, c.length);

/** Whether a clip plays a note, rather than only keeping it. */
export const isPlayed = (c: Clip, n: Note) => n.start >= 0 && n.start < playedBeats(c);

/** Whether a pitch is a black key. */
export const isBlackKey = (pitch: number) => [1, 3, 6, 8, 10].includes(pitch % 12);

/**
 * The song with some notes of a clip replaced, each by the one in the same place of `into`. Without one there,
 * the note is removed; those left over in `into` are added. The song itself if there is nothing to do.
 * In a clip that follows the chords, `out` are its notes as heard, and as such they are kept from then on (see heardClip).
 */
export function replaceNotes(s: Song, clipId: string, out: readonly Note[], into: readonly Note[]): Song {
  const at = placedClips(s, [clipId])[0];
  if (!at || (!out.length && !into.length)) return s;
  const clip = heardClip(s, at.clip);
  const notes = clip.notes.flatMap(n => {
    const i = out.indexOf(n);
    return i < 0 ? [n] : into.slice(i, i + 1);
  });
  return putClip(s, at.trackId, { ...clip, notes: [...notes, ...into.slice(out.length)] });
}

/** The song with a lane of a clip replaced. */
export function putLane(s: Song, clipId: string, kind: LaneKind, points: readonly LanePoint[]): Song {
  const at = placedClips(s, [clipId])[0];
  return at ? putClip(s, at.trackId, withLane(at.clip, kind, points)) : s;
}

/**
 * Notes moved together, in beats and semitones. They keep their places relative to each other: the move stops at
 * the start of the clip, and at the lowest and highest pitch. Past the end of the clip they are kept, but not played.
 */
export function shiftNotes(notes: readonly Note[], beats: number, semis: number): Note[] {
  if (!notes.length) return [];
  const by = Math.max(beats, Math.min(0, -Math.min(...notes.map(n => n.start)))), pitches = notes.map(n => n.pitch);
  const up = clamp(semis, -Math.min(...pitches), MAX_PITCH - Math.max(...pitches));
  return notes.map(n => ({ ...n, start: tidy(n.start + by), pitch: n.pitch + up }));
}

/** The key at a beat of a clip, for notes that are to keep to it; where there is none, they are free. */
export type KeyOver = (beat: number) => SongKey | undefined;

/**
 * Notes moved together, in beats and in steps of the key where each starts, so that those in the key stay in it. As with shiftNotes the move stops at the
 * start of the clip, and at the lowest and highest pitch.
 */
export function shiftNotesInKey(notes: readonly Note[], beats: number, steps: number, keyOver: KeyOver): Note[] {
  const at = (by: number) => notes.map(n => { const key = keyOver(n.start); return key ? moveInKey(key, n.pitch, by) : n.pitch + by; });
  let by = steps;
  while (by && at(by).some(p => p < 0 || p > MAX_PITCH)) by -= Math.sign(by);
  const pitches = at(by);
  return shiftNotes(notes, beats, 0).map((n, i) => ({ ...n, pitch: pitches[i] }));
}

/** Notes on the nearest pitches of the key each starts in. */
export const fitNotes = (notes: readonly Note[], keyOver: KeyOver): Note[] =>
  notes.map(n => { const key = keyOver(n.start), pitch = key ? nearestInKey(key, n.pitch) : n.pitch; return pitch === n.pitch ? n : { ...n, pitch }; });

/** Notes with their starts or ends moved by some beats, each at least `min` long unless it was shorter. */
export function resizeNotes(notes: readonly Note[], edge: 'start' | 'end', beats: number, min = MIN_LENGTH): Note[] {
  return notes.map(n => {
    const least = Math.min(min, n.length);
    if (edge === 'end') return { ...n, length: tidy(Math.max(least, n.length + beats)) };
    const by = clamp(beats, Math.min(0, -n.start), n.length - least);
    return { ...n, start: tidy(n.start + by), length: tidy(n.length - by) };
  });
}

/**
 * Notes with their starts on the nearest lines of the song's grid; their lengths stay. clipStart: where in the song
 * their clip starts, as it may be off the grid itself. A note in the clip stays in it.
 */
export function quantizeNotes(notes: readonly Note[], grid: Grid, clipStart: number): Note[] {
  if (!grid) return [...notes];
  return notes.map(n => {
    let start = tidy(snapTo(clipStart + n.start, grid) - clipStart);
    while (start < 0 && n.start >= 0) start = tidy(stepEnd(clipStart + start, grid) - clipStart);
    return start === n.start ? n : { ...n, start };
  });
}

/** Copies of notes placed right after them, as a group; with a grid, so many of its steps later. step: how long one is, or 0. */
export function duplicateNotes(notes: readonly Note[], step: number): Note[] {
  if (!notes.length) return [];
  const span = Math.max(...notes.map(n => n.start + n.length)) - Math.min(...notes.map(n => n.start));
  return shiftNotes(notes, step > 0 ? Math.ceil(span / step - 1e-6) * step : span, 0);
}

/** The average velocity of notes, and notes made that much louder or softer together, keeping their differences. */
export const velocityOf = (notes: readonly Note[]) => notes.reduce((sum, n) => sum + n.vel, 0) / (notes.length || 1);
/** The softest a note is played: nothing goes below a whisper, as a silent note would be hard to find. */
export const MIN_VELOCITY = 0.01;
/** See velocityOf. */
export function setVelocity(notes: readonly Note[], vel: number): Note[] {
  const by = vel - velocityOf(notes);
  return notes.map(n => ({ ...n, vel: clamp(n.vel + by, MIN_VELOCITY, 1) }));
}

/** The notes that touch a box: from beat a to b, and from pitch low to high. */
export const notesIn = (notes: readonly Note[], a: number, b: number, low: number, high: number) =>
  notes.filter(n => n.start < b && n.start + n.length > a && n.pitch >= low && n.pitch <= high);

/** The beats a piano roll shows of a clip: all its notes, what it plays, and a bar after that. */
export function rollRange(c: Clip, beatsPerBar: number): { from: number; to: number } {
  const starts = c.notes.map(n => n.start), ends = c.notes.map(n => n.start + n.length);
  return { from: Math.floor(Math.min(0, ...starts)), to: Math.ceil(Math.max(playedBeats(c), ...ends)) + beatsPerBar };
}
