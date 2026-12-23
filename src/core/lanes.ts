// The lanes of a clip: pitch bend, modulation, volume and pan that move while its notes play. A lane is a row of steps, each
// holding a value until the next one. Pure rules: what a lane may hold, what falls due as the song plays, and painting.
// It imports only types, as core/song.ts uses it.
import type { Clip } from './song';

/** A value from a beat of the clip on, until the next point. A pair rather than an object, as MIDI files bring thousands. */
export type LanePoint = readonly [beat: number, value: number];
export type LaneKind = 'bend' | 'mod' | 'vol' | 'pan';
/** A clip's lanes. Those that never leave their resting value are left out. */
export type Lanes = Partial<Record<LaneKind, readonly LanePoint[]>>;

/** What a lane holds. rest: the value where nothing is painted; holds: the last value stays after the clip, until the next one starts. */
export interface LaneSpec {
  label: string; min: number; max: number; rest: number; holds?: boolean;
  /** A value in words. */
  text(v: number): string;
  /** What it does, for the user. */
  tip: string;
}

const signed = (v: number, unit: string) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(Math.round(v * 100) / 100)} ${unit}`;
const percent = (v: number) => `${Math.round(v * 100)}%`;
/** The furthest a note bends, in semitones, as in most synthesizers. */
export const MAX_BEND = 24;

/** The lanes there are, in the order they are offered. */
export const LANES: Record<LaneKind, LaneSpec> = {
  bend: { label: 'Pitch bend', min: -MAX_BEND, max: MAX_BEND, rest: 0, text: v => signed(v, 'st'), tip: 'Bends the pitch of the notes, in semitones.' },
  mod: { label: 'Modulation', min: 0, max: 1, rest: 0, text: percent, tip: 'The modulation wheel: vibrato, as deep as Vibrato on KEYS allows, and the Mod jack.' },
  vol: { label: 'Volume', min: 0, max: 1, rest: 1, holds: true, text: percent, tip: 'Turns the track down. 100% is as loud as its Vol knob says.' },
  pan: { label: 'Pan', min: -1, max: 1, rest: 0, holds: true, text: v => (Math.abs(v) < 0.005 ? 'middle' : `${percent(Math.abs(v))} ${v < 0 ? 'left' : 'right'}`), tip: 'Moves the track to the left (down) or right (up) of where its Pan knob puts it.' },
};
/** The names of the lanes, in the same order. */
export const LANE_KINDS = Object.keys(LANES) as LaneKind[];
/** What the strip under the piano roll may show: the velocities of the notes, a lane, or nothing. */
export type RollLane = LaneKind | 'vel' | 'off';
export const ROLL_LANES: readonly RollLane[] = ['vel', ...LANE_KINDS, 'off'];
/** The most points a lane keeps. */
export const MAX_LANE_POINTS = 20_000;

/** Slack for comparing beats, which adding and taking away leaves crumbs on. */
const HAIR = 1e-9;
const tidy = (beat: number) => Math.round(beat * 1e6) / 1e6;

/** The value at a beat of the clip: of the last point up to it, or `rest` before the first. */
export function valueAt(points: readonly LanePoint[] | undefined, beat: number, rest: number): number {
  let v = rest;
  for (const p of points ?? []) { if (p[0] > beat) break; v = p[1]; }
  return v;
}

/** A lane without the points that change nothing. */
export function thinLane(points: readonly LanePoint[], rest: number): LanePoint[] {
  const out: LanePoint[] = [];
  for (const p of points) if (p[1] !== (out[out.length - 1]?.[1] ?? rest)) out.push(p);
  return out;
}

/** A clip with one of its lanes replaced; one that never leaves its resting value is taken away. */
export function withLane({ lanes, ...clip }: Clip, kind: LaneKind, points: readonly LanePoint[]): Clip {
  const { [kind]: _old, ...rest } = lanes ?? {};
  const thin = thinLane(points, LANES[kind].rest), next: Lanes = thin.length ? { ...rest, [kind]: thin } : rest;
  return Object.keys(next).length ? { ...clip, lanes: next } : clip;
}

// ---------------------------------------------------------------------------------------------------
// Playing

/** A lane's value changing, at a beat of the song. */
export interface LaneEvent { beat: number; value: number }

/**
 * What a lane does from beat `from` up to but not including `to`, in order. Every round of a repeating clip starts the lane over,
 * and a clip without the lane is played at rest. Empty for a track that has no such lane.
 */
export function laneEvents(clips: readonly Clip[], kind: LaneKind, from: number, to: number): LaneEvent[] {
  if (!clips.some(c => c.lanes?.[kind]?.length)) return [];
  const { rest, holds } = LANES[kind], out: (LaneEvent & { over?: boolean })[] = [];
  const due = (beat: number) => beat >= from && beat < to;
  for (const c of clips) {
    const points = c.lanes?.[kind] ?? [], end = c.start + c.length, size = c.loop ?? c.length;
    if (c.start >= to || end < from) continue;
    const last = c.loop ? Math.floor((Math.min(to, end) - c.start) / size) : 0;
    for (let k = c.loop ? Math.max(0, Math.floor((from - c.start) / size)) : 0; k <= last; k++) {
      const round = c.start + k * size;
      if (due(round) && round < end - HAIR) out.push({ beat: round, value: valueAt(points, 0, rest) });
      for (const [at, value] of points) if (at > 0 && at < size && due(round + at) && round + at < end) out.push({ beat: round + at, value });
    }
    if (!holds && due(end)) out.push({ beat: end, value: rest, over: true });
  }
  // Where one clip meets the next, the first ends before the other starts
  return out.sort((a, b) => a.beat - b.beat || +!!b.over - +!!a.over).map(({ beat, value }) => ({ beat, value }));
}

/** A lane's value at a beat of the song, for starting to play there. */
export function laneAt(clips: readonly Clip[], kind: LaneKind, beat: number): number {
  const { rest, holds } = LANES[kind];
  const latest = (from: readonly Clip[]) => from.reduce<Clip | undefined>((a, b) => (a && a.start > b.start ? a : b), undefined);
  const begun = clips.filter(c => c.start <= beat), c = latest(begun.filter(x => beat < x.start + x.length)) ?? (holds ? latest(begun) : undefined);
  if (!c) return rest;
  const size = c.loop ?? c.length, at = Math.min(beat - c.start, c.length - 2 * HAIR);
  return valueAt(c.lanes?.[kind], c.loop ? at % size : at, rest);
}

// ---------------------------------------------------------------------------------------------------
// Painting

/** Beats of the clip as numbered cells of `step` beats, and the value each was painted. */
export type Stroke = ReadonlyMap<number, number>;

/** A stroke gone on from one place to another: every cell between them, with values along the straight line. */
export function strokeTo(stroke: Stroke, a: LaneEvent, b: LaneEvent, step: number): Stroke {
  const out = new Map(stroke), from = Math.floor(a.beat / step + HAIR), to = Math.floor(b.beat / step + HAIR), dir = from <= to ? 1 : -1;
  for (let i = from; ; i += dir) {
    out.set(i, from === to ? b.value : a.value + (b.value - a.value) * (i - from) / (to - from));
    if (i === to) return out;
  }
}

/** A lane with a stroke painted over it. Only what was painted changes: after it the lane goes on as it did. */
export function paintLane(points: readonly LanePoint[] | undefined, stroke: Stroke, step: number, rest: number): LanePoint[] {
  const cell = (beat: number) => Math.floor(beat / step + HAIR);
  const out: LanePoint[] = (points ?? []).filter(p => !stroke.has(cell(p[0])));
  for (const [i, value] of stroke) {
    out.push([tidy(i * step), value]);
    if (stroke.has(i + 1)) continue;
    const next = tidy((i + 1) * step);
    if (!points?.some(p => p[0] === next)) out.push([next, valueAt(points, next, rest)]);
  }
  return thinLane(out.sort((a, b) => a[0] - b[0]), rest);
}

/**
 * A lane whose clip now starts `by` beats later: its points stay where they are in the song. loop: how long the clip's rounds are,
 * if it repeats, as then what is cut off at the front comes round at the end.
 */
export function shiftLane(points: readonly LanePoint[], by: number, loop: number | undefined, rest: number): LanePoint[] {
  if (!loop) return points.map(p => [tidy(p[0] - by), p[1]]);
  const turn = (beat: number) => { const at = tidy((((beat - by) % loop) + loop) % loop); return at >= loop ? 0 : at; };
  const round: LanePoint[] = [[0, valueAt(points, 0, rest)], ...points.filter(p => p[0] > 0 && p[0] < loop)];
  const moved = round.map((p): LanePoint => [turn(p[0]), p[1]]).sort((a, b) => a[0] - b[0]);
  const front = ((by % loop) + loop) % loop;
  return thinLane(moved[0][0] > 0 ? [[0, valueAt(round, front, rest)], ...moved] : moved, rest);
}

// ---------------------------------------------------------------------------------------------------
// Checking what is read back

const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** The lanes in saved data of unknown shape: numbers in range, points in order. undefined for none. */
export function sanitizeLanes(x: unknown, maxBeat: number): Lanes | undefined {
  if (!x || typeof x !== 'object') return undefined;
  const out: Lanes = {};
  for (const kind of LANE_KINDS) {
    const points = (x as Record<string, unknown>)[kind], { min, max, rest } = LANES[kind];
    if (!Array.isArray(points)) continue;
    const good = points.flatMap((p): LanePoint[] =>
      (Array.isArray(p) && isNumber(p[0]) && isNumber(p[1]) && Math.abs(p[0]) <= maxBeat ? [[p[0], Math.min(max, Math.max(min, p[1]))]] : []));
    const thin = thinLane(good.sort((a, b) => a[0] - b[0]), rest).slice(0, MAX_LANE_POINTS);
    if (thin.length) out[kind] = thin;
  }
  return Object.keys(out).length ? out : undefined;
}
