// Changing drawn wavetables: drawing on a frame, its overtones, tidying it, and the row of frames. Every function gives something new and leaves what
// it was given as it was. Pure rules, over waveFrame.ts; ui/wavetable/ is the editor, and core/ai/waveOps.ts the assistant's way. See decision 143.
import { clamp } from './params';
import { lineValue, paintedOver } from './takeLines';
import { asTones, framePartials, MAX_FRAMES, MAX_TONES, MAX_WAVE_POINTS, shapeOf, thinnedWave, tidyPhase, toneFrame, type Frame, type WavePoint } from './waveFrame';

/** The simple waves a frame can start from. */
export const SHAPES: readonly { id: string; name: string; frame: Frame }[] = [
  { id: 'sine', name: 'Sine', frame: { tones: [1] } },
  { id: 'triangle', name: 'Triangle', frame: { points: [[0, 0], [0.25, 1], [0.75, -1], [1, 0]] } },
  { id: 'saw', name: 'Saw', frame: { points: [[0, 1], [1, -1]] } },
  { id: 'square', name: 'Square', frame: { points: [[0, 1], [0.5, 1], [0.5, -1], [1, -1]] } },
  { id: 'pulse', name: 'Pulse', frame: { points: [[0, 1], [0.1, 1], [0.1, -1], [1, -1]] } },
];

/** The grid that drawing can keep to: how many steps there are along the round, and from the middle to the top. */
export const GRID_X = 16, GRID_Y = 8;
const cell = (x: number) => clamp(Math.floor(x * GRID_X), 0, GRID_X - 1);
export const snapHeight = (v: number) => Math.round(v * GRID_Y) / GRID_Y;
export const snapPlace = (x: number) => Math.round(x * GRID_X) / GRID_X;

/** A shape with a line drawn over it, from one point to another. On the grid, each step it passes becomes level. */
export function drawnOver(points: readonly WavePoint[], from: WavePoint, to: WavePoint, grid = false): WavePoint[] {
  const [a, b] = from[0] <= to[0] ? [from, to] : [to, from];
  if (!grid) return paintedOver(points, a[0] === b[0] ? [to] : [a, b], 1);
  let out: readonly WavePoint[] = points;
  for (let c = cell(a[0]); c <= cell(b[0]); c++) {
    const mid = clamp((c + 0.5) / GRID_X, a[0], b[0]), v = c === cell(to[0]) ? to[1] : a[1] + (b[0] > a[0] ? ((b[1] - a[1]) * (mid - a[0])) / (b[0] - a[0]) : 0);
    out = paintedOver(out, [[c / GRID_X, snapHeight(v)], [(c + 1) / GRID_X, snapHeight(v)]], 1);
  }
  return [...out];
}
/** A frame of a shape that was drawn. */
export const drawnFrame = (points: readonly WavePoint[]): Frame => ({ points: thinnedWave(points) });

/** Adds a point to a shape, and says which it is; null where there is no room. */
export function withPoint(points: readonly WavePoint[], at: WavePoint): { points: WavePoint[]; index: number } | null {
  if (points.length >= MAX_WAVE_POINTS) return null;
  const i = points.findIndex(p => p[0] > at[0]), index = i < 0 ? points.length : i;
  return { points: [...points.slice(0, index), at, ...points.slice(index)], index };
}
/** Moves a point, between its neighbours. The first and the last stay at the ends of the round if they are there. */
export function pointMoved(points: readonly WavePoint[], i: number, [x, v]: WavePoint): WavePoint[] {
  const stays = (i === 0 && points[i][0] === 0) || (i === points.length - 1 && points[i][0] === 1);
  const at = stays ? points[i][0] : clamp(x, points[i - 1]?.[0] ?? 0, points[i + 1]?.[0] ?? 1);
  return points.map((p, k) => (k === i ? [at, clamp(v, -1, 1)] : p));
}
/** Whether a point can be taken away: there must be two left. */
export const canDropPoint = (points: readonly WavePoint[]) => points.length > 2;
export const withoutPoint = (points: readonly WavePoint[], i: number): WavePoint[] => (canDropPoint(points) ? points.filter((_, k) => k !== i) : [...points]);

/** The softest an overtone is shown, in dB: below it is silent. */
export const SOFTEST_DB = -60;
/** How high the bar of an overtone is, from 0 to 1, and the strength for a height. */
export const barOf = (strength: number) => (strength > 0 ? clamp(1 - (20 * Math.log10(strength)) / SOFTEST_DB, 0, 1) : 0);
export const strengthOf = (bar: number) => (bar <= 0.005 ? 0 : 10 ** ((SOFTEST_DB * (1 - Math.min(1, bar))) / 20));

/** A frame with some of its overtones, numbered from 1, given other strengths. */
export function withTones(f: Frame, strengths: ReadonlyMap<number, number>): Frame {
  const { tones, phases } = asTones(f), n = Math.max(tones.length, ...strengths.keys());
  return toneFrame(Array.from({ length: n }, (_, i) => strengths.get(i + 1) ?? tones[i] ?? 0), phases);
}
/** A frame without the overtones above one. */
export function withoutAbove(f: Frame, last: number): Frame { const { tones, phases } = asTones(f); return toneFrame(tones.slice(0, last), phases); }

/** A duller, rounder frame: high overtones become weaker. */
export function smoothed(f: Frame): Frame {
  const { tones, phases } = asTones(f);
  return toneFrame(tones.map((a, i) => a * Math.exp(-(((i) / 24) ** 2))), phases);
}
/** A frame played from its end to its start. */
export function turnedRound(f: Frame): Frame {
  if ('points' in f) return { points: f.points.map(([x, v]): WavePoint => [Math.round((1 - x) * 1e5) / 1e5, v]).reverse() };
  return toneFrame(f.tones, f.tones.map((_, i) => 0.5 - (f.phases?.[i] ?? 0)));
}
/** A frame moved by a share of its round, to the right above 0; what goes out at one end comes in at the other. */
export function movedAlong(f: Frame, by: number): Frame {
  const s = by - Math.floor(by);
  if (!s) return f;
  if ('tones' in f) return toneFrame(f.tones, f.tones.map((_, i) => (f.phases?.[i] ?? 0) - (i + 1) * s));
  const p = f.points, cut = 1 - s, at = (x: number) => Math.round(x * 1e5) / 1e5;
  const all: WavePoint[] = [
    [0, lineValue(p, cut)], ...p.filter(([x]) => x > cut).map(([x, v]): WavePoint => [at(x - cut), v]), [at(s), p[p.length - 1][1]],
    [at(s), p[0][1]], ...p.filter(([x]) => x < cut).map(([x, v]): WavePoint => [at(x + s), v]), [1, lineValue(p, cut, 'before')],
  ];
  return drawnFrame(all);
}
/** A frame whose overtones all begin together, as sines. It sounds nearly the same by itself, and blends with others of its kind without cancelling them. */
export const linedUp = (f: Frame): Frame => toneFrame(asTones(f).tones);
/** Whether its overtones begin together already. */
export const isLinedUp = (f: Frame) => !asTones(f).phases;

/** One frame between two, `t` of the way. Two drawn with as many points move from one shape to the other; any others go from the overtones of one to those of the other, by the shortest way round. */
function between(a: Frame, b: Frame, t: number): Frame {
  if ('points' in a && 'points' in b && a.points.length === b.points.length) {
    return { points: a.points.map(([x, v], i): WavePoint => [Math.round((x + (b.points[i][0] - x) * t) * 1e5) / 1e5, Math.round((v + (b.points[i][1] - v) * t) * 1e4) / 1e4]) };
  }
  const from = asTones(a), to = asTones(b), n = Math.max(from.tones.length, to.tones.length), all = Array.from({ length: n }, (_, i) => i);
  const turn = (f: typeof from, other: typeof from, i: number) => (f.tones[i] ? f.phases?.[i] ?? 0 : other.phases?.[i] ?? 0);
  return toneFrame(all.map(i => (from.tones[i] ?? 0) * (1 - t) + (to.tones[i] ?? 0) * t), all.map(i => {
    const p = turn(from, to, i), way = tidyPhase(turn(to, from, i) - p);
    return p + (way > 0.5 ? way - 1 : way) * t;
  }));
}

/** The row of frames with others put after one. */
export const withFrames = (frames: readonly Frame[], after: number, more: readonly Frame[]) => [...frames.slice(0, after + 1), ...more, ...frames.slice(after + 1)].slice(0, MAX_FRAMES);
/** The row without one frame; the last one stays. */
export const withoutFrame = (frames: readonly Frame[], i: number) => (frames.length > 1 ? frames.filter((_, k) => k !== i) : [...frames]);
/** The row with one frame changed. */
export const withFrame = (frames: readonly Frame[], i: number, f: Frame) => frames.map((x, k) => (k === i ? f : x));
/** The row with a frame taken from one place to another. */
export function frameMoved(frames: readonly Frame[], from: number, to: number): Frame[] {
  const rest = frames.filter((_, k) => k !== from);
  rest.splice(clamp(to, 0, rest.length), 0, frames[from]);
  return rest;
}
/** The row with `count` new frames between frame i and the next, going from the one to the other. */
export function filledAfter(frames: readonly Frame[], i: number, count: number): Frame[] {
  const next = frames[i + 1], n = Math.min(count, MAX_FRAMES - frames.length);
  return next && n > 0 ? withFrames(frames, i, Array.from({ length: n }, (_, k) => between(frames[i], next, (k + 1) / (n + 1)))) : [...frames];
}
/** The row filled to `total` frames, evenly between those there are. */
export function filledTo(frames: readonly Frame[], total: number): Frame[] {
  const gaps = frames.length - 1, more = Math.min(MAX_FRAMES, total) - frames.length;
  if (gaps < 1 || more < 1) return [...frames];
  return frames.flatMap((f, i) => (i === gaps ? [f] : filledAfter([f, frames[i + 1]], 0, Math.floor((more * (i + 1)) / gaps) - Math.floor((more * i) / gaps)).slice(0, -1)));
}
/** How much two neighbours cancel each other half-way between them: 1 is not at all, 0 is silence. */
export function blendOf(a: Frame, b: Frame): number {
  const p = framePartials(a), q = framePartials(b), n = MAX_TONES;
  let one = 0, two = 0, both = 0;
  for (let k = 1; k <= n; k++) {
    one += p.cos[k] ** 2 + p.sin[k] ** 2; two += q.cos[k] ** 2 + q.sin[k] ** 2;
    both += ((p.cos[k] + q.cos[k]) / 2) ** 2 + ((p.sin[k] + q.sin[k]) / 2) ** 2;
  }
  const least = Math.min(one, two);
  return least > 0 ? Math.min(1, Math.sqrt(both / least)) : 1;
}
/** Whether a frame is silent. */
export const isSilent = (f: Frame) => shapeOf(f).every(p => Math.abs(p[1]) < 1e-3);
