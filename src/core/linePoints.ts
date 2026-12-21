// Editing the points of a knob's line (core/automation.ts): what a press meets, and what adding, moving and removing points gives.
// Heights are in knob travel, 0 to 1, as the line is drawn. Points have no ids; the picked ones are known by their places in the line.
import { lineAt, stepped, type Line } from './automation';
import type { LanePoint } from './lanes';
import { clamp, fromNorm, toNorm } from './params';
import { MAX_BEAT } from './songTime';
import type { ParamDef } from './types';

/** A place on a line's strip. */
export interface Spot { beat: number; travel: number }

/** A changed line, and where the picked points are in it. */
export interface Edited { points: Line; picked: readonly number[] }

/** What a press meets: a point, or the piece of the line between two points, or before the first or after the last one. */
export type Met = { point: number } | { piece: readonly number[] };

/** How the strip is drawn, in pixels per beat and for the whole travel. */
export interface Scale { zoom: number; height: number }

/** The size of the crumbs left by moving back and forth. */
const tidy = (beat: number) => Math.round(beat * 1e6) / 1e6;

/** How far a place is from the straight piece between two others, all in pixels. */
function fromPiece(x: number, y: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1, dy = y2 - y1, long = dx * dx + dy * dy;
  const along = long ? clamp(((x - x1) * dx + (y - y1) * dy) / long, 0, 1) : 0;
  return Math.hypot(x - x1 - along * dx, y - y1 - along * dy);
}

/** What is at a place: the nearest point within `reach` pixels, else the piece within `near` pixels, if any. */
export function metAt(points: Line, pd: ParamDef, at: Spot, { zoom, height }: Scale, reach: number, near: number): Met | null {
  let best = -1, least = reach;
  points.forEach(([beat, v], i) => {
    const far = Math.hypot((beat - at.beat) * zoom, (toNorm(pd, v) - at.travel) * height);
    if (far <= least) { best = i; least = far; }
  });
  if (best >= 0) return { point: best };
  const next = points.findIndex(p => p[0] > at.beat), a = next < 0 ? points.length - 1 : next - 1;
  const y = (i: number) => toNorm(pd, points[i][1]) * height;
  const flat = next <= 0 || stepped(pd), held = Math.max(0, a);
  const far = flat ? Math.abs(y(held) - at.travel * height)
    : fromPiece(at.beat * zoom, at.travel * height, points[a][0] * zoom, y(a), points[next][0] * zoom, y(next));
  return far > near ? null : { piece: flat ? [held] : [a, next] };
}

/** The points inside a box between two of its corners. */
export function pointsIn(points: Line, pd: ParamDef, a: Spot, b: Spot): number[] {
  const inside = (x: number, p: number, q: number) => x >= Math.min(p, q) && x <= Math.max(p, q);
  return points.flatMap(([beat, v], i) => (inside(beat, a.beat, b.beat) && inside(toNorm(pd, v), a.travel, b.travel) ? [i] : []));
}

/** The value at a height, as far as the knob goes. */
export const valueAtTravel = (pd: ParamDef, travel: number) => fromNorm(pd, travel);

/**
 * The line with one more point, picked. On the beat of another point it makes a jump there, from or to the new one: before says
 * whether it goes first. onLine: it takes the value the line has there already.
 */
export function addPoint(points: Line, pd: ParamDef, at: Spot, { before = false, onLine = false } = {}): Edited {
  const beat = tidy(clamp(at.beat, 0, MAX_BEAT)), value = onLine ? lineAt(points, pd, beat) : fromNorm(pd, at.travel);
  const next = points.findIndex(p => (before ? p[0] >= beat : p[0] > beat)), i = next < 0 ? points.length : next;
  return { points: [...points.slice(0, i), [beat, value], ...points.slice(i)], picked: [i] };
}

/**
 * The line with some points moved together, by beats and knob travel. They keep their shape: the move stops where the first of them
 * meets the start of the song or the end of the knob's travel. They may pass others, and those stay where they are.
 */
export function movePoints(points: Line, picked: readonly number[], pd: ParamDef, beats: number, travel: number): Edited {
  const moving = new Set(picked), chosen = points.filter((_, i) => moving.has(i));
  if (!chosen.length) return { points, picked };
  const heights = chosen.map(p => toNorm(pd, p[1]));
  const by = Math.max(beats, -Math.min(...chosen.map(p => p[0]))), up = clamp(travel, -Math.min(...heights), 1 - Math.max(...heights));
  const moved = points.map((p, i): { p: LanePoint; on: boolean } => (!moving.has(i) ? { p, on: false }
    : { p: [tidy(p[0] + by), up ? fromNorm(pd, toNorm(pd, p[1]) + up) : p[1]], on: true }));
  moved.sort((a, b) => a.p[0] - b.p[0]);
  return { points: moved.map(m => m.p), picked: moved.flatMap((m, i) => (m.on ? [i] : [])) };
}

/** The line with a value given to some points. */
export const setPoints = (points: Line, picked: readonly number[], pd: ParamDef, value: number): Line =>
  points.map((p, i): LanePoint => (picked.includes(i) ? [p[0], clamp(value, pd.min, pd.max)] : p));

/** The line without some points. */
export const removePoints = (points: Line, picked: readonly number[]): Line => points.filter((_, i) => !picked.includes(i));

/** A line as heights, to be put on another knob with fromHeights. */
export const toHeights = (points: Line, pd: ParamDef): Line => points.map(([beat, v]): LanePoint => [beat, toNorm(pd, v)]);
/** The line of a knob from heights. */
export const fromHeights = (heights: Line, pd: ParamDef): Line => heights.map(([beat, h]): LanePoint => [beat, fromNorm(pd, h)]);
