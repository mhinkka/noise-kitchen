// The fades of a recording on the timeline, and the edges where it is cut: how loud a piece of it is at each moment. Fades are lengths in
// seconds, as a recording runs by the clock, and belong to the start and end of the clip: in a repeating clip, to its first and last round.
// Pure rules only: audio/clipPlayer.ts carries them out, ui/tracks/clipFades.tsx draws them. See decision 76.
import type { AudioTake } from './audioClips';
import { MAX_CLIP_GAIN } from './levels';
import type { Clip } from './song';
import { secondsBetween, type Tempo } from './songTime';
import { lineValue, type TakeLine } from './takeLines';

/** How long a recording takes to come and go where it is cut, in seconds, so that the cut does not click. */
export const EDGE = 0.004;
/** The shortest fade kept, in seconds: a shorter one is no more than the edge has anyway. */
const SHORTEST = 0.005;
/** In how many straight steps a fade is played: few enough to schedule, too many to hear. */
const STEPS = 16;

/** The lengths of a clip's fades, in seconds; 0 for none. */
export interface Fades { in: number; out: number }

/** How loud a sound is at share x (0–1) of a fade in, or as far from the end of a fade out: a quarter of a sine, so that two sounds that fade into each other stay as loud. */
export const fadeLevel = (x: number) => Math.sin((Math.PI / 2) * Math.min(1, Math.max(0, x)));

/** The fades of a clip as they are played: as set, or shortened in proportion where the clip is too short for both. */
export function fadesOf(c: Clip, t: Tempo): Fades {
  const a = c.audio?.fadeIn ?? 0, b = c.audio?.fadeOut ?? 0;
  if (!a && !b) return { in: 0, out: 0 };
  const share = Math.min(1, secondsBetween(t, c.start, c.start + c.length) / (a + b));
  return { in: a * share, out: b * share };
}

/** An audio clip with its fades set, in seconds: one left out stays, and one of 0 goes away. Any other clip as it is. */
export function withFades(c: Clip, set: Partial<Fades>): Clip {
  if (!c.audio) return c;
  const { fadeIn, fadeOut, ...audio } = c.audio, a = set.in ?? fadeIn ?? 0, b = set.out ?? fadeOut ?? 0;
  if (a === (fadeIn ?? 0) && b === (fadeOut ?? 0)) return c;
  const tidy = (secs: number) => Math.round(secs * 1e4) / 1e4;
  const next: AudioTake = { ...audio, ...(a >= SHORTEST ? { fadeIn: tidy(a) } : {}), ...(b >= SHORTEST ? { fadeOut: tidy(b) } : {}) };
  return { ...c, audio: next };
}

/** What a piece of a recording needs to know of its clip, for how loud it is. */
export interface PieceShape {
  /** How loud it plays, as a gain. */
  gain: number;
  /** What is painted along it: gains by seconds of the sound that plays. */
  levels?: TakeLine;
  /** The fades of its clip as they are played, in seconds. */
  fades: Fades;
  /** How long the clip has played where the piece starts, and how long it goes on after the piece, in seconds. */
  into: number;
  left: number;
  /** Whether another clip has just played the same sound up to where this starts, and whether one goes on with it where this ends. */
  joinIn: boolean;
  joinOut: boolean;
}

/** One place on the way of a gain: seconds from where the sound starts, and the gain there. In between it goes straight. */
export type GainPoint = [secs: number, gain: number];

/**
 * How loud a piece is while it plays. late: how much of its beginning is left out, in seconds; length: how long the piece is, with that;
 * offset: how far into the recording it starts to play; rest: how much of the recording there is from there on. The last point is where it ends.
 *
 * Cut edges come and go over EDGE. Where another clip goes on with the same sound, this one plays EDGE longer, and so goes while the other
 * comes: the two are the same sound, so together they are as loud as it always was.
 */
export function gainPoints(p: PieceShape, { late, length, offset, rest }: { late: number; length: number; offset: number; rest: number }): GainPoint[] {
  const end = Math.min(length - late + (p.joinOut ? EDGE : 0), rest);
  if (!(end > 0)) return [];
  const into = p.into + late, left = p.left + length - late, { fades } = p;
  const at = (x: number) => Math.min(MAX_CLIP_GAIN, p.gain * lineValue(p.levels, offset + x))
    * (fades.in ? fadeLevel((into + x) / fades.in) : 1) * (fades.out ? fadeLevel((left - x) / fades.out) : 1)
    // One played from its first sound keeps its attack
    * (offset > 0 || p.joinIn ? Math.min(1, x / EDGE) : 1) * Math.min(1, Math.max(0, (end - x) / EDGE));
  const places = [0, EDGE, end - EDGE, end];
  for (let k = 0; k <= STEPS; k++) {
    if (fades.in) places.push((k / STEPS) * fades.in - into);
    if (fades.out) places.push(left - (k / STEPS) * fades.out);
  }
  for (const [secs] of p.levels ?? []) places.push(secs - offset);
  const kept = [...new Set(places.filter(x => x >= 0 && x <= end))].sort((a, b) => a - b);
  return kept.map((x): GainPoint => [x, at(x)]);
}
