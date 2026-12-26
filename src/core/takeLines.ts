// The volume and pitch painted along a recording (AudioTake.levels and bends): points joined by straight lines, in seconds of the sample as it was recorded, so that
// what is painted on a breath stays on it when the clip is moved, split, trimmed, stretched or turned round. Two points at one moment make a jump.
// Outside its points a line keeps the value of its ends. Pure rules, which know nothing of clips: core/clipPainting.ts paints on those. See decision 138.
import { MAX_CLIP_GAIN } from './levels';
import { along, type TimeMap } from './stretch';

/** Points of [seconds, value], in order. The values are gains for the volume, and semitones for the pitch. */
export type TakeLine = readonly TakePoint[];
export type TakePoint = readonly [secs: number, value: number];

/** The most points a line keeps, and how long a jump takes when it is played, in seconds, so that it does not click. */
export const MAX_TAKE_POINTS = 4000, JUMP = 0.004;

/** How the height of a volume is bent: enough to have room both for what is a little softer and for silence. */
const BEND = 4;
/** How far down the line of a volume lies, from 0 at the top, for the loudest a recording plays, to 1. */
export const lineOfGain = (gain: number) => 1 - (Math.min(MAX_CLIP_GAIN, Math.max(0, gain)) / MAX_CLIP_GAIN) ** (1 / BEND);
/** The volume whose line lies that far down. */
export const gainOfLine = (down: number) => (1 - Math.min(1, Math.max(0, down))) ** BEND * MAX_CLIP_GAIN;

/** The furthest the pitch is painted, in semitones up or down. */
export const MAX_BEND_ST = 12;

/** What is painted: the volume or the pitch, by the field of AudioTake that keeps it. */
export type LineKind = 'levels' | 'bends';
/** What differs between the two. rest: the value that changes nothing; downOf, valueOf: how far down it is drawn, from 0 to 1, and back; near: how far a point may be from the line without it, as a part of that height. */
interface LineSpec { name: string; rest: number; min: number; max: number; downOf(value: number): number; valueOf(down: number): number; near: number }
export const LINES: Record<LineKind, LineSpec> = {
  levels: { name: 'volume', rest: 1, min: 0, max: MAX_CLIP_GAIN, downOf: lineOfGain, valueOf: gainOfLine, near: 0.004 },
  bends: { name: 'pitch', rest: 0, min: -MAX_BEND_ST, max: MAX_BEND_ST, downOf: v => (MAX_BEND_ST - v) / (2 * MAX_BEND_ST), valueOf: down => MAX_BEND_ST * (1 - 2 * down), near: 0.0005 },
};

/** Moments are kept to a hundredth of a millisecond, and values as exactly as a gain is. */
const tidySecs = (secs: number) => Math.round(secs * 1e5) / 1e5, tidyValue = (v: number) => Math.round(v * 1e4) / 1e4;

/** The value at a moment, or that of a volume left alone without a line; where the line jumps, that before or after the jump. */
export function lineValue(line: TakeLine | undefined, secs: number, side: 'before' | 'after' = 'after'): number {
  if (!line?.length) return LINES.levels.rest;
  // The first point past the moment, or at it for what is before a jump
  let low = 0, high = line.length;
  while (low < high) { const mid = (low + high) >> 1; if (side === 'after' ? line[mid][0] <= secs : line[mid][0] < secs) low = mid + 1; else high = mid; }
  if (!low) return line[0][1];
  if (low === line.length) return line[low - 1][1];
  const [s0, v0] = line[low - 1], [s1, v1] = line[low];
  return s1 > s0 ? v0 + ((v1 - v0) * (secs - s0)) / (s1 - s0) : v1;
}

/** A line with a stretch of it painted over: `over` in order, from its first moment to its last. secs: how long the recording is. */
export function paintedOver(line: TakeLine | undefined, over: TakeLine, secs: number, kind: LineKind = 'levels'): TakePoint[] {
  const put = over.map(([s, v]): TakePoint => [tidySecs(s), tidyValue(v)]), from = put[0][0], to = put[put.length - 1][0], was: TakeLine = line ?? [[0, LINES[kind].rest]];
  return [
    ...(line ?? []).filter(p => p[0] < from), ...(from > 0 ? [[from, lineValue(was, from, 'before')] as const] : []),
    ...put,
    ...(to < tidySecs(secs) ? [[to, lineValue(was, to)] as const] : []), ...(line ?? []).filter(p => p[0] > to),
  ];
}

/** A line without the points that make no difference, or undefined if it changes nothing. (The way of Douglas and Peucker: ends stay, and the point furthest from the line between them, until all are near.) */
export function thinned(line: TakeLine, kind: LineKind = 'levels'): TakeLine | undefined {
  const { rest, near, downOf } = LINES[kind];
  if (line.every(p => Math.abs(p[1] - rest) < 2e-3)) return undefined;
  const keep = new Uint8Array(line.length), parts: [number, number][] = [[0, line.length - 1]];
  keep[0] = keep[line.length - 1] = 1;
  for (let part = parts.pop(); part; part = parts.pop()) {
    const [a, b] = part, [s0, v0] = line[a], [s1, v1] = line[b];
    let far = near, at = -1;
    for (let i = a + 1; i < b; i++) {
      const [s, v] = line[i], x = s1 > s0 ? (s - s0) / (s1 - s0) : 0;
      // Between two points of one moment nothing is heard
      const off = s1 > s0 ? Math.abs(downOf(v) - downOf(v0 + (v1 - v0) * x)) : 0;
      if (off > far) { far = off; at = i; }
    }
    if (at >= 0) { keep[at] = 1; parts.push([a, at], [at, b]); }
  }
  const out = line.filter((_, i) => keep[i]);
  return out.length > 1 && out.every(p => p[1] === out[0][1]) ? [out[0]] : out;
}

/** The line for a part of a recording that became a sample of its own. */
export const linePart = (line: TakeLine, from: number, to: number): TakeLine =>
  [[0, lineValue(line, from)], ...line.filter(p => p[0] > from && p[0] < to).map(([s, v]): TakePoint => [tidySecs(s - from), v]), [tidySecs(to - from), lineValue(line, to, 'before')]];

/** Whether two lines are the same, as those of the parts of a split recording are. */
export const sameLine = (a: TakeLine | undefined, b: TakeLine | undefined) => a === b || (a?.length === b?.length && !!a?.every((p, i) => p[0] === b![i][0] && p[1] === b![i][1]));

/** How the sound of a recording is made ahead of playing, if it is: see Fitted in core/audioTime.ts. */
interface Made { map: TimeMap; part?: { from: number } }

/** A line of a recording that may be played from its other end, in seconds from where it then begins. */
export const turnedLine = (line: TakeLine, secs: number, back: boolean): TakeLine => (back ? line.map(([s, v]): TakePoint => [secs - s, v]).reverse() : line);

/** A line in seconds of the sound that plays, which may be turned round, stretched, and only a part of the recording. Jumps take a moment there. */
export function playedLine(line: TakeLine, secs: number, back: boolean, made?: Made): TakeLine {
  const turned = turnedLine(line, secs, back);
  const at = made ? turned.map(([s, v]): TakePoint => [along(made.map, s - (made.part?.from ?? 0), 0), v]) : turned;
  return at.flatMap(([s, v], i): TakePoint[] => {
    const before = at[i - 1]?.[0], after = at[i + 1]?.[0];
    if (before === s && after === s) return [];
    if (after === s) return [[s - Math.min(JUMP, before === undefined ? Infinity : s - before) / 2, v]];
    if (before === s) return [[s + Math.min(JUMP, after === undefined ? Infinity : after - s) / 2, v]];
    return [[s, v]];
  });
}

/** A line read back from storage, or undefined if there is none. secs: how long the recording is. */
export function sanitizeLine(x: unknown, secs: number, kind: LineKind = 'levels'): TakeLine | undefined {
  const { rest, min, max } = LINES[kind];
  if (!Array.isArray(x)) return undefined;
  const good = x.slice(0, MAX_TAKE_POINTS).flatMap((p): TakePoint[] => (Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])
    ? [[Math.min(secs, Math.max(0, p[0] as number)), Math.min(max, Math.max(min, p[1] as number))]] : []));
  return good.length && good.some(p => p[1] !== rest) ? good.sort((a, b) => a[0] - b[0]) : undefined;
}

/** Whether two lines do the same, however their points are written: nowhere further apart than this, in what the kind is counted in. */
export function alikeLines(a: TakeLine | undefined, b: TakeLine | undefined, kind: LineKind, within: number): boolean {
  const p = a ?? [[0, LINES[kind].rest] as const], q = b ?? [[0, LINES[kind].rest] as const];
  return a === b || [...p, ...q].every(([secs]) => (['before', 'after'] as const).every(side => Math.abs(lineValue(p, secs, side) - lineValue(q, secs, side)) <= within));
}

/** How long the pitch takes to go from one note's bend to that of the next, at each side, in seconds; and the pause from which it goes back to none in between. */
export const RAMP = 0.03;
const PAUSE = 0.12;

/** The line that bends some notes, each by so many semitones: level along each, and going over to the next. at, secs: where a note begins and how long it is, in seconds. */
export function noteLine(notes: readonly { at: number; secs: number; by: number }[]): TakePoint[] {
  const out: TakePoint[] = [];
  notes.forEach(({ at, secs, by }, i) => {
    const last = notes[i - 1], end = last ? last.at + last.secs : -Infinity;
    if (at - end >= PAUSE) {
      if (last) out.push([end, last.by], [end + RAMP, 0]);
      out.push([Math.max(0, at - RAMP), 0], [at, by]);
    } else out.push([end - Math.min(RAMP, last.secs / 4), last.by], [Math.max(end, at) + Math.min(RAMP, secs / 4), by]);
  });
  const last = notes[notes.length - 1];
  if (last) out.push([last.at + last.secs, last.by], [last.at + last.secs + RAMP, 0]);
  return out;
}

/** Two lines as one that does what both do together, within what the kind allows. */
export function summedLines(a: TakeLine | undefined, b: TakeLine, kind: LineKind): TakeLine {
  if (!a) return b;
  const { min, max } = LINES[kind], sum = (secs: number, side: 'before' | 'after') => Math.min(max, Math.max(min, lineValue(a, secs, side) + lineValue(b, secs, side)));
  return [...new Set([...a, ...b].map(p => p[0]))].sort((x, y) => x - y).flatMap((secs): TakePoint[] => {
    const before = sum(secs, 'before'), after = sum(secs, 'after');
    return before === after ? [[secs, after]] : [[secs, before], [secs, after]];
  });
}
