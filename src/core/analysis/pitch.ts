// The note a sound plays, found by comparing the sound with itself moved along: it is most alike after one round of its wave. This is the way of
// McLeod and Wyvill. It holds also where the strongest partial is not the note, as in many basses, and says how clear the note is.
import { noteOf } from './scale';

/** The lowest and highest note looked for, in Hz. */
const LOWEST = 25, HIGHEST = 4500;
/** How much of the sound one look compares, in seconds, and how many looks are taken. */
const LOOK = 0.09, LOOKS = 14;
/** A peak counts as the first round of the wave if it is this near to the highest one. */
const NEAR_TOP = 0.93;
/** The clearness from which a look has a note, and what a sure one has: 1 is a wave that repeats exactly. */
const CLEAR = 0.8, SURE = 0.93;
/** How close two looks must be to agree, in semitones. */
const AGREE = 0.5;

/** One look: the note, with decimals, as MIDI counts, and how clear it is, 0 to 1. */
export interface Look { note: number; clear: number }

/** The top of the curve through three neighbours, as a part of a step from the middle one, and its height. */
function top(a: number, b: number, c: number): { by: number; height: number } {
  const bend = a - 2 * b + c, by = bend < 0 ? (0.5 * (a - c)) / bend : 0;
  return { by, height: b - 0.25 * (a - c) * by };
}

/** How alike a stretch is to itself moved along by 0 to `most` samples, 1 where it is the same; null for silence. */
export function alikeness(x: Float32Array, from: number, to: number, most: number): Float32Array | null {
  const size = to - from;
  let mean = 0;
  for (let i = from; i < to; i++) mean += x[i];
  mean /= size;
  const alike = new Float32Array(most + 1);
  // What two stretches would be if they were the same: it is worked out from the one before
  let same = 0;
  for (let i = from; i < to; i++) same += 2 * (x[i] - mean) ** 2;
  if (!(same > 1e-9 * size)) return null;
  for (let lag = 0; lag <= most; lag++) {
    let sum = 0;
    for (let i = from; i + lag < to; i++) sum += (x[i] - mean) * (x[i + lag] - mean);
    alike[lag] = same > 0 ? (2 * sum) / same : 0;
    same -= (x[from + lag] - mean) ** 2 + (x[to - 1 - lag] - mean) ** 2;
  }
  return alike;
}

/** The highest place of each hill, after the one at the start: the distances that may be one round of the wave. */
export function hillsOf(alike: Float32Array): number[] {
  const most = alike.length - 1, hills: number[] = [];
  let lag = 1, best = 0;
  while (lag < most && alike[lag] > 0) lag++;
  for (; lag < most; lag++) {
    if (alike[lag] > 0) { if (!best || alike[lag] > alike[best]) best = lag; } else if (best) { hills.push(best); best = 0; }
  }
  if (best && best < most - 1) hills.push(best);
  return hills;
}

/** One round of the wave in samples, with decimals, from the hill it is on, and how high that is. */
export function roundAt(alike: Float32Array, hill: number): { round: number; height: number } {
  const most = alike.length - 1, peak = top(alike[hill - 1], alike[hill], alike[hill + 1]);
  let round = hill + peak.by;
  // Counted over many rounds, a short one comes out exactly
  for (let n = 2; n * round < most - 1; n *= 2) {
    const near = Math.round(n * round), i = [near - 1, near, near + 1].reduce((a, b) => (alike[b] > alike[a] ? b : a));
    if (i < 1 || i >= most || alike[i] < alike[hill] * 0.9) break;
    const t = top(alike[i - 1], alike[i], alike[i + 1]);
    if (Math.abs(t.by) > 1) break;
    round = (i + t.by) / n;
  }
  return { round, height: Math.min(1, peak.height) };
}

/** The note of a short stretch; null if it does not repeat at all. */
export function lookAt(x: Float32Array, rate: number, from = 0, to = x.length): Look | null {
  const most = Math.min(Math.floor((to - from) / 2), Math.ceil(rate / LOWEST) + 2), least = Math.max(2, Math.floor(rate / HIGHEST));
  const alike = most > least + 2 ? alikeness(x, from, to, most) : null;
  if (!alike) return null;
  const seen = hillsOf(alike).filter(h => h >= least), highest = Math.max(0, ...seen.map(h => alike[h]));
  const first = seen.find(h => alike[h] >= highest * NEAR_TOP);
  if (!first) return null;
  const { round, height } = roundAt(alike, first);
  return { note: noteOf(rate / round), clear: height };
}

/** What was found. note: as MIDI counts, with decimals; sure: whether nearly all of the sound says so; glide: how many semitones it moves from its start to its end, if it does. */
export interface Pitch { note: number; sure: boolean; glide?: number }

const middle = (list: readonly number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

/** The note of a sound between two places, in samples: where it is loud, past its attack. Null if it has no clear one, as drums, noise and chords. */
export function pitchOf(x: Float32Array, rate: number, from = 0, to = x.length): Pitch | null {
  const size = Math.min(to - from, Math.round(LOOK * rate)), room = to - from - size;
  const count = room < size / 4 ? 1 : LOOKS, looks: (Look | null)[] = [];
  for (let i = 0; i < count; i++) { const at = from + Math.round((room * (i + 0.5)) / count); looks.push(lookAt(x, rate, at, at + size)); }
  const clear = looks.filter((l): l is Look => !!l && l.clear >= CLEAR);
  if (clear.length < Math.max(1, count * 0.5)) return null;
  const notes = clear.map(l => l.note), note = middle(notes), agree = notes.filter(n => Math.abs(n - note) < AGREE).length;
  const certain = clear.filter(l => l.clear >= SURE).length;
  if (agree >= count * 0.6 || (count < 3 && agree)) return { note, sure: agree >= count * 0.8 && certain >= count * 0.6 };
  // It moves: a glide goes one way, step by step, where a melody or a loop goes to and fro
  const steps = notes.slice(1).map((n, i) => n - notes[i]), way = Math.sign(notes[notes.length - 1] - notes[0]);
  if (clear.length < count * 0.7 || steps.some(s => s * way < -AGREE || Math.abs(s) > 12)) return null;
  return { note: notes[notes.length - 1], sure: false, glide: notes[notes.length - 1] - notes[0] };
}
