// The hits of a recording: where its sounds are struck (core/onsets.ts), as places to cut it at, and putting the pieces on the beat. How strong
// each hit is tells which to leave out where all would be too many. Pure rules. See decision 129.
import { isAudioClip, type AudioClip } from './audioClips';
import { paceOf } from './audioTime';
import { splitClips, splitsAt } from './clipCut';
import { EDGE } from './clipFades';
import type { Hit } from './onsets';
import { MIN_LENGTH, putClip, type Clip, type Song } from './song';
import { beatsBack, beatsIn, secondsBetween, type Tempo } from './songTime';
import { firstSound } from './takeRounds';
import { placedClips, snapTo, type Grid } from './timeline';

export type { Hit };

/** The most hits cut at in one go: more pieces than that are no help, and slow to show. */
export const MOST_CUTS = 400;

/** The hits left of all when asked for some share of them, from 0 for only the strongest to 1 for all. Equally strong ones stay or go together. */
export function hitsAt(hits: readonly Hit[], share: number): readonly Hit[] {
  const least = (1 - Math.min(1, Math.max(0, share))) ** 2, top = hits.reduce((m, h) => Math.max(m, h.strength), 0);
  return hits.filter(h => h.strength >= least * top - 1e-9);
}

/** Where a clip can be cut at the hits of its recording: at which beats of the song, in order, and how strong each is. A repeating clip has them in every round. */
export function hitPlaces(c: AudioClip, t: Tempo, hits: readonly Hit[]): { beat: number; strength: number }[] {
  const size = c.loop ?? c.length, end = c.start + c.length, out: { beat: number; strength: number }[] = [];
  // A little before the hit, so that the edge of the cut does not soften it. Backwards, the hit is where its sound ends
  const times = hits.map(({ at, strength }) => ({ secs: c.audio.back ? c.audio.secs - at + EDGE : at - EDGE, strength })).sort((a, b) => a.secs - b.secs);
  for (let from = c.start; from < end - 1e-6; from += size) {
    const first = firstSound(t, from, c.audio), pace = paceOf(t, c.audio, first), to = Math.min(end, from + size);
    for (const { secs, strength } of times) {
      const beat = Math.round((secs < 0 ? first - beatsBack(pace, first, -secs) : first + beatsIn(pace, first, secs)) * 1e6) / 1e6, last = out[out.length - 1];
      if (beat < from || beat >= to || !splitsAt(c, beat)) continue;
      // Of two nearer than a piece can be short, the stronger
      if (!last || beat - last.beat >= MIN_LENGTH) out.push({ beat, strength }); else if (strength > last.strength) last.strength = strength;
    }
  }
  return out;
}

/** The strongest so many of some places, in order. */
export const strongest = <P extends { beat: number; strength: number }>(places: readonly P[], count: number): P[] =>
  [...places].sort((a, b) => b.strength - a.strength || a.beat - b.beat).slice(0, count).sort((a, b) => a.beat - b.beat);

/** The song with clips cut at some beats each, and the ids of the parts made. The first part of each keeps its id. */
export function cutAtAll(s: Song, cuts: readonly { id: string; beats: readonly number[] }[]): { song: Song; parts: string[] } {
  const parts: string[] = [];
  let song = s;
  for (const { id, beats } of cuts) {
    const repeats = !!placedClips(s, [id])[0]?.clip.loop;
    let left = [id];
    for (const beat of [...beats].sort((a, b) => a - b)) {
      const { song: next, after } = splitClips(song, left, beat);
      if (!after.length) continue;
      song = next;
      parts.push(...after);
      // What comes is in the last part, or, of a repeating clip, in what is left of its rounds
      left = repeats ? [...left, ...after] : after;
    }
  }
  return { song, parts };
}

/** How near to the grid counts as on it, in seconds: a cut lies EDGE before its hit, which at half speed is twice as long. */
const NEAR_BEAT = 2 * EDGE + 5e-4;

/** Whether a recording starts on the grid, or as little before or after it as a cut lies before its hit: that hit is on the beat then. */
export function startsOnBeat(c: Clip, t: Tempo, grid: Grid): boolean {
  const to = snapTo(c.start, grid);
  return secondsBetween(t, Math.min(to, c.start), Math.max(to, c.start)) <= NEAR_BEAT;
}

/** Where recordings in a row start once those that move are on the grid. Where two would start at one place, the later keeps its distance to the one before, and none goes past one that stays. */
export function startsOnGrid(row: readonly AudioClip[], moves: (c: AudioClip) => boolean, grid: Grid): number[] {
  const now: number[] = [];
  row.forEach((c, i) => {
    if (!moves(c)) { now.push(c.start); return; }
    const before = i ? now[i - 1] : -Infinity, wall = row.slice(i + 1).find(x => !moves(x))?.start ?? Infinity;
    let to = snapTo(c.start, grid);
    if (to < before + MIN_LENGTH && i) to = Math.max(before + MIN_LENGTH, c.start + before - row[i - 1].start);
    if (to > wall - MIN_LENGTH) to = Math.max(before + MIN_LENGTH, Math.min(c.start, wall - MIN_LENGTH));
    now.push(Math.round(to * 1e6) / 1e6);
  });
  return now;
}

/**
 * Recordings moved so that each starts on the grid: those that change.
 * Nothing is stretched: one that would now reach into the next is cut short, and one that leaves early leaves a gap, since what follows in its recording is
 * mostly the hit of the next piece, which would sound twice. Those not named stay, but are cut short in the same way.
 */
export function onBeat(clips: readonly Clip[], ids: readonly string[], t: Tempo, grid: Grid): AudioClip[] {
  const row = clips.filter(isAudioClip).sort((a, b) => a.start - b.start), now = startsOnGrid(row, c => ids.includes(c.id) && !startsOnBeat(c, t, grid), grid);
  return row.flatMap((c, i) => {
    const next = row[i + 1], apart = next && c.start + c.length <= next.start + 1e-6;
    const length = apart && now[i] + c.length > now[i + 1] ? Math.max(MIN_LENGTH, Math.round((now[i + 1] - now[i]) * 1e6) / 1e6) : c.length;
    return Math.abs(now[i] - c.start) < 1e-6 && length === c.length ? [] : [{ ...c, start: now[i], length }];
  });
}

/** The song with these recordings on the grid, on each track by itself. */
export const putOnBeat = (s: Song, ids: readonly string[], grid: Grid): Song =>
  s.tracks.reduce((x, t) => (t.clips.some(c => ids.includes(c.id)) ? onBeat(t.clips, ids, s, grid).reduce((y, c) => putClip(y, t.id, c), x) : x), s);
