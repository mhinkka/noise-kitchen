// The rounds of a recording made while the song went round a loop: one sound in which the loop was played several times, of which a clip plays
// one. Where a round begins in the recording is counted in seconds, so a round stays whole when the tempo changes. Pure rules; the clips a
// take makes are in core/recordedTake.ts. See decision 77.
import type { AudioTake } from './audioClips';
import { paceOf } from './audioTime';
import type { Clip } from './song';
import { beatsBack, beatsIn, type Tempo } from './songTime';

/** The rounds in a recording, and which one plays. */
export interface Rounds {
  /** How far into the recording the first round ends, in seconds: less than a round if the recording began in the middle of one. */
  first: number;
  /** How long each round is, in seconds. */
  each: number;
  /** How many rounds there are, the last perhaps broken off. */
  count: number;
  /** The round that plays, from 0. */
  now: number;
  /** Those left to choose from, in order, once some were deleted; missing means all. */
  kept?: readonly number[];
}

/** The most rounds a recording can have. */
const MAX_ROUNDS = 1000;
/** How much of a round may be missing for it to count as whole, in seconds. */
const NEARLY = 0.05;

/** The rounds of a recording read back from storage, or undefined if they make no sense. */
export function sanitizeRounds(x: unknown): Rounds | undefined {
  const r = x as Partial<Record<keyof Rounds, unknown>> | null;
  if (!r || typeof r !== 'object') return undefined;
  const { first, each, count, now, kept } = r;
  const time = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
  if (!time(first) || !time(each) || !Number.isInteger(count) || (count as number) < 2 || (count as number) > MAX_ROUNDS) return undefined;
  const plays = Number.isInteger(now) ? Math.max(0, Math.min((count as number) - 1, now as number)) : 0;
  const left = Array.isArray(kept) ? [...new Set([...kept, plays])].filter(k => Number.isInteger(k) && k >= 0 && k < (count as number)).sort((a, b) => a - b) : undefined;
  return { first, each, count: count as number, now: plays, ...(left && left.length < (count as number) ? { kept: left } : {}) };
}

/** The rounds there are to choose from. */
export const roundsLeft = (r: Rounds): readonly number[] => r.kept ?? Array.from({ length: r.count }, (_, k) => k);

/** The rounds without one of them; if that is the one that plays, the one before it does, or else the next. undefined where it is the only one. */
export function withoutRound(r: Rounds, k: number): Rounds | undefined {
  const left = roundsLeft(r), i = left.indexOf(k);
  if (left.length < 2) return undefined;
  return i < 0 ? r : { ...r, kept: left.filter(x => x !== k), now: r.now === k ? left[i ? i - 1 : 1] : r.now };
}

/** How far into the recording a round begins, in seconds: below 0 for a first one that the recording began in the middle of. */
export const roundStart = (r: Rounds, k = r.now) => r.first + (k - 1) * r.each;

/** The beat at which the first sound of a recording lies, or would, for a clip (or a round of a repeating one) that starts at a beat. */
export function firstSound(tempo: Tempo, start: number, { at, rounds, bpm }: Pick<AudioTake, 'at' | 'rounds' | 'bpm'>): number {
  const t = paceOf(tempo, { bpm }, start); // one with rounds has one pace
  const place = start + at, into = rounds ? roundStart(rounds) : 0;
  return into > 0 ? place - beatsBack(t, place, into) : into < 0 ? place + beatsIn(t, place, -into) : place;
}

/** How much of a round is in a recording of so many seconds. */
const heardOf = (r: Rounds, k: number, secs: number) => Math.min(secs, roundStart(r, k) + r.each) - Math.max(0, roundStart(r, k));
/** Whether all of a round is in a recording of so many seconds. */
export const isWhole = (r: Rounds, k: number, secs: number) => heardOf(r, k, secs) >= r.each - NEARLY;

/** The round to play at first: the last whole one, as people stop once it went well, or else the longest. */
export function bestRound(r: Rounds, secs: number): number {
  const all = Array.from({ length: r.count }, (_, k) => k), whole = all.filter(k => isWhole(r, k, secs));
  return whole.length ? whole[whole.length - 1] : all.reduce((a, b) => (heardOf(r, b, secs) > heardOf(r, a, secs) ? b : a));
}

/** A clip that plays another round of its recording, in the same place; one without that round as it is. */
export function withRound(c: Clip, k: number): Clip {
  const r = c.audio?.rounds;
  return !r || k === r.now || k < 0 || k >= r.count ? c : { ...c, audio: { ...c.audio!, rounds: { ...r, now: k } } };
}
