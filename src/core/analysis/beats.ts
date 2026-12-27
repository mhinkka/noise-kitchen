// The beat of a piece of music: how fast it goes, where each beat is, and where the bars begin; with the other tempos it could as well be counted in, as
// nobody can always tell 70 beats a minute from 140. Read from what starts when (course.ts). See decision 159.
import type { MusicCourse } from './course';

/** The tempos that are looked for. */
export const SLOWEST = 50, FASTEST = 210;
/** The tempos a song can have, as core/song.ts says, which is not taken into the worker for this. */
const MIN_BPM = 30, MAX_BPM = 300;
/** The tempo that people count most music near, and how many octaves away from it one is half as likely or so. */
const USUAL = 115, SPREAD = 0.75;
/** How many tempos are told at most, and how likely one must be beside the likeliest. */
const TOLD = 4, CLOSE = 0.35;
/** The bars that are looked for, in beats. */
const BARS = [4, 3];

/** A way of counting the music. at: the beats, in seconds; bpm: the steady tempo nearest to them; first: which of them begins the first bar; drift: how far the beats stray from that steady tempo at most, in seconds; score: how well it fits, 1 for the one that fits best, which is not always the likeliest. */
export interface BeatFound { bpm: number; at: number[]; perBar: number; first: number; drift: number; score: number }
/** The beats without their bars, and the bars they could have (see barsOf). */
export interface Pulse extends Omit<BeatFound, 'perBar' | 'first'> { bars: BarsLike[] }
/** Bars that beats could have. late: whether the beats are really halfway between those followed, as where a cymbal or a chord comes after each kick; by: how much the bass and what starts speak for them; back: how much louder the second and the fourth beat are struck than all else, as by a snare, in bars of four. */
export interface BarsLike { perBar: number; first: number; late: boolean; by: number; back: number }
/** What was found: the likeliest first; none where nothing repeats. sure: whether the first stands well before the others. */
export interface BeatsHeard { found: Pulse[]; sure: boolean }

/** A row without its slow changes, with a spread of 1: so that a quiet verse counts as much as a loud chorus. */
function evened(row: Float32Array, half: number): Float32Array {
  const sums = new Float64Array(row.length + 1), squares = new Float64Array(row.length + 1);
  row.forEach((v, i) => { sums[i + 1] = sums[i] + v; squares[i + 1] = squares[i] + v * v; });
  const all = Math.sqrt(squares[row.length] / Math.max(1, row.length)) || 1;
  return row.map((v, i) => {
    const a = Math.max(0, i - half), b = Math.min(row.length, i + half + 1), mean = (sums[b] - sums[a]) / (b - a), spread = Math.sqrt(Math.max(0, (squares[b] - squares[a]) / (b - a) - mean * mean));
    return Math.max(-1, Math.min(5, (v - mean) / (spread + 0.15 * all)));
  });
}

/** How alike a row is to itself some moments later, for every whole number of moments up to `most`, 1 at none. */
function repeats(row: Float32Array, most: number): Float32Array {
  const out = new Float32Array(most + 2);
  let whole = 1;
  for (let lag = 0; lag < out.length && lag < row.length; lag++) {
    let v = 0;
    for (let i = lag; i < row.length; i++) v += row[i] * row[i - lag];
    v /= row.length - lag;
    if (!lag) whole = v || 1;
    out[lag] = v / whole;
  }
  return out;
}
const between = (row: ArrayLike<number>, at: number) => { const i = Math.floor(at), part = at - i; return (row[i] ?? 0) * (1 - part) + (row[i + 1] ?? 0) * part; };

/** The beats at about a tempo: the row of moments that are strong and evenly apart (the shortest path of Ellis). tight: how much evenness counts. */
function follow(row: Float32Array, period: number, tight = 100): number[] {
  const best = new Float32Array(row.length), from = new Int32Array(row.length).fill(-1), near = Math.max(1, Math.round(period / 2)), far = Math.round(period * 2);
  const cost = Float32Array.from({ length: far + 1 }, (_, d) => (d ? -tight * Math.log2(d / period) ** 2 : 0));
  for (let i = 0; i < row.length; i++) {
    let top = 0, at = -1;
    for (let d = near; d <= far && d <= i; d++) { const v = best[i - d] + cost[d]; if (v > top) { top = v; at = i - d; } }
    best[i] = row[i] + top; from[i] = at;
  }
  // From the best end in the last beat or so, back to the start
  let end = row.length - 1;
  for (let i = Math.max(0, row.length - Math.round(period * 1.2)); i < row.length; i++) if (best[i] > best[end]) end = i;
  const out: number[] = [];
  for (let i = end; i >= 0; i = from[i]) out.unshift(i);
  return out;
}

/** The line nearest to some beats: when the first is and how far they are apart. The outliers of a pause or a fill are taken out once. */
function steady(at: readonly number[]): { start: number; gap: number; drift: number } {
  const fit = (use: readonly number[]) => {
    const n = use.length, mi = use.reduce((a, b) => a + b, 0) / n, mt = use.reduce((a, i) => a + at[i], 0) / n;
    let up = 0, down = 0;
    for (const i of use) { up += (i - mi) * (at[i] - mt); down += (i - mi) ** 2; }
    const gap = down ? up / down : 0.5;
    return { start: mt - gap * mi, gap };
  };
  const all = at.map((_, i) => i);
  let line = fit(all);
  const off = all.map(i => Math.abs(at[i] - line.start - line.gap * i)), middle = [...off].sort((a, b) => a - b)[Math.floor(off.length * 0.8)], kept = all.filter(i => off[i] <= middle + 1e-9);
  if (kept.length > 3) line = fit(kept);
  // Of nine in ten beats: one found late means nothing
  const left = all.map(i => Math.abs(at[i] - line.start - line.gap * i)).sort((a, b) => a - b);
  return { ...line, drift: left[Math.floor((left.length - 1) * 0.9)] };
}

/** How near to the best the half of its tempo must come to go before it. */
const LEVEL = 0.85;
/** How well a tempo must fit to be more than chance, and up to how many seconds of sound: in a longer one chance fits less and less, while soft music fits as it did. */
const LEAST = 0.02, CHANCE = 45;
/** How far followed beats must stray, in seconds, before an even beat is tried in their place, and how much of what they catch it must catch then. */
const STRAY = 0.04, AS_GOOD = 0.75;
/** How far from the line nearest to the beats an even beat is looked for: its start in seconds, and its tempo as a part of it. */
const SHIFT = 0.15, BEND = 0.006;

/**
 * The even beat that explains the music about as well as beats that stray, if there is one: sounds that swell, as strings do, draw the beats that are
 * followed away from where they are, while a tempo that truly changes leaves any even beat behind.
 */
function evenBeat(row: Float32Array, at: readonly number[], near: number, hop: number): { at: number[]; gap: number } | undefined {
  const top = (t: number) => { const i = Math.round(t / hop); return Math.max(row[i - 1] ?? 0, row[i] ?? 0, row[i + 1] ?? 0); };
  const mean = row.reduce((v, x) => v + x, 0) / row.length, followed = at.reduce((v, t) => v + top(t), 0) / at.length - mean;
  let best = -Infinity, start = 0, gap = near;
  // As fine as the last beat can tell
  for (let g = near * (1 - BEND), step = hop / 2 / at.length; g <= near * (1 + BEND); g += step) for (let s = at[0] - SHIFT; s <= at[0] + SHIFT; s += hop / 2) {
    let v = 0;
    for (let i = 0; i < at.length; i++) v += top(s + i * g);
    if (v > best) { best = v; start = s; gap = g; }
  }
  return best / at.length - mean < followed * AS_GOOD ? undefined : { at: at.map((_, i) => start + i * gap).filter(t => t >= 0 && t < row.length * hop), gap };
}

/** Finds the beat. */
export function beatsOf({ hop, starts, lows, secs }: MusicCourse): BeatsHeard {
  if (secs < 3 || !starts.some(v => v > 0.001)) return { found: [], sure: false };
  const half = Math.round(1.5 / hop), all = evened(starts, half), low = evened(lows, half), row = all.map((v, i) => v + 0.6 * low[i]);
  const longest = Math.min(row.length - 2, Math.ceil(((60 / SLOWEST) * 8) / hop)), alike = repeats(row, longest);
  /** How well a tempo fits: what comes back after one beat, two, four and a bar of it. */
  const fits = (bpm: number) => {
    const lag = 60 / bpm / hop;
    let v = 0, w = 0;
    for (const [n, by] of [[1, 1], [2, 1], [4, 1], [8, 0.7]] as const) if (lag * n <= longest) { v += between(alike, lag * n) * by; w += by; }
    return v / w;
  };
  const usual = (bpm: number) => Math.exp(-0.5 * (Math.log2(bpm / USUAL) / SPREAD) ** 2);
  const tempos: { bpm: number; score: number }[] = [];
  const curve = Array.from({ length: Math.ceil(Math.log(FASTEST / SLOWEST) / 0.004) }, (_, i) => { const bpm = SLOWEST * Math.exp(i * 0.004); return { bpm, score: Math.max(0, fits(bpm)) * usual(bpm) }; });
  curve.forEach((c, i) => { if (c.score > 0 && c.score >= (curve[i - 1]?.score ?? 0) && c.score > (curve[i + 1]?.score ?? 0)) tempos.push(c); });
  tempos.sort((a, b) => b.score - a.score);
  const top = tempos[0]?.score ?? 0, apart = tempos.filter((t, i) => t.score >= top * CLOSE && !tempos.slice(0, i).some(o => Math.abs(Math.log(o.bpm / t.bpm)) < 0.04)).slice(0, TOLD);
  if (top < LEAST * Math.min(1, Math.sqrt(CHANCE / secs))) return { found: [], sure: false };
  // Where a tempo and its double fit about as well, people mostly count the slower one
  const slower = apart.findIndex(t => t.score >= top * LEVEL && Math.abs(Math.log(apart[0].bpm / t.bpm / 2)) < 0.04);
  if (slower > 0) apart.unshift(...apart.splice(slower, 1));
  const found = apart.map(({ bpm, score }): Pulse => {
    const beats = follow(row, 60 / bpm / hop), at = beats.map(i => refined(row, i) * hop), line = steady(at);
    const even = line.drift > STRAY ? evenBeat(starts, at, line.gap, hop) : undefined, own = even?.at ?? at;
    return { bpm: 60 / (even?.gap ?? line.gap), at: own, drift: even ? 0 : line.drift, score: score / top, bars: barsOf(own, hop, all, low) };
  });
  // Whether music goes at 70 or at 140 is often a matter of taste: both are there to choose
  const [likely] = found, loud = (first: number) => likely.at.reduce((v, t, i) => (i % 2 === first ? v + (row[Math.round(t / hop)] ?? 0) : v), 0);
  const others = [likely.at.filter((_, i) => i % 2 === +(loud(1) > loud(0))), likely.at.flatMap((t, i, { [i + 1]: next }) => (next === undefined ? [t] : [t, (t + next) / 2]))];
  others.forEach((at, i) => {
    const bpm = i ? likely.bpm * 2 : likely.bpm / 2;
    if (at.length > 3 && bpm >= MIN_BPM && bpm <= MAX_BPM && !found.some(p => Math.abs(Math.log(p.bpm / bpm)) < 0.04)) found.push({ bpm, at, drift: likely.drift, score: 0, bars: barsOf(at, hop, all, low) });
  });
  return { found, sure: !found.some((p, i) => i > 0 && p.score >= 0.75) };
}

/** The top between moments, from the three highest. */
function refined(row: Float32Array, i: number): number {
  const a = row[i - 1] ?? 0, b = row[i], c = row[i + 1] ?? 0, bend = a - 2 * b + c;
  return bend < 0 && b >= a && b >= c ? i + (0.5 * (a - c)) / bend : i;
}

/** The places between beats, one for each but the last. */
export const halfway = (at: readonly number[]) => at.slice(1).map((t, i) => (t + at[i]) / 2);

/** How much the beginning of a bar shows in the bass and in all that starts. */
const BASS = 0.6, ALL = 0.2;

/** Every way of making bars of some beats, with how much the bass comes and starts where they begin. The harmony has its say after that (musicHeard.ts). */
function barsOf(at: readonly number[], hop: number, all: Float32Array, low: Float32Array): BarsLike[] {
  const between = halfway(at), halves = at.flatMap((t, i) => (i < between.length ? [t, between[i]] : [t]));
  const near = (row: Float32Array, t: number) => { const i = Math.round(t / hop); return Math.max(row[i - 1] ?? 0, row[i] ?? 0, row[i + 1] ?? 0); };
  const spread = (v: number[]) => { const mean = v.reduce((a, b) => a + b, 0) / v.length, s = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length) || 1; return v.map(x => (x - mean) / s); };
  const bass = spread(halves.map(t => near(low, t))), loud = spread(halves.map(t => near(all, t))), out: BarsLike[] = [];
  // What stands at the very start has nothing before it to be compared with
  const weight = halves.map((t, i) => (t < 0.15 ? 0 : bass[i] * BASS + loud[i] * ALL));
  const usual = loud.reduce((a, b) => a + b, 0) / loud.length;
  /** How loud every second beat is, from one on, beside all half beats. */
  const backbeat = (from: number) => { let v = 0, n = 0; for (let i = from + 2; i < halves.length; i += 4) { v += loud[i]; n++; } return n ? v / n - usual : 0; };
  for (const perBar of BARS) for (const late of [false, true]) for (let first = 0; first < perBar; first++) {
    let v = 0, n = 0;
    for (let i = first * 2 + +late; i < halves.length; i += perBar * 2) { v += weight[i]; n++; }
    if (n) out.push({ perBar, first, late, by: v / n, back: perBar === 4 ? backbeat(first * 2 + +late) : 0 });
  }
  return out;
}
