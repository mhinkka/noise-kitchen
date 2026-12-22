// Automation: knobs that follow a line drawn along the song. A line is a row of points kept with the module whose knob it
// moves (ModuleState.auto), in beats from the start of the song. It only borrows the knob while the song plays: the knob's own
// value stays in params. Pure rules; audio/automation.ts plays the lines. See decision 36.
import { MAX_LANE_POINTS, type LanePoint } from './lanes';
import { clamp, fromNorm, isToggle, toNorm } from './params';
import { MAX_BEAT } from './songTime';
import { defOf, isSub } from './subpatch';
import type { ModuleState, ParamDef, Patch } from './types';

/** A knob's line: points in order of their beats. Two on one beat make a jump. */
export type Line = readonly LanePoint[];

/** Whether a knob can follow a line. A knob on a sub-patch can if the one it shows inside can. */
export const canAutomate = (pd: ParamDef) => !pd.noauto;

/** Whether a knob jumps from point to point, having nothing between its values. */
export const stepped = (pd: ParamDef) => isToggle(pd) || !!pd.step;

/**
 * A line's value at a beat. Before its first point it has that one's value, and after the last one that one's. Between two it moves
 * straight in knob travel, so that a cutoff sweeps evenly; a switch or a knob with steps waits for the next point.
 */
export function lineAt(points: Line, pd: ParamDef, beat: number): number {
  // The number of points up to the beat, by halving: at a jump, the last of its points counts
  let n = 0;
  for (let end = points.length; n < end;) {
    const mid = (n + end) >> 1;
    if (points[mid][0] <= beat) n = mid + 1; else end = mid;
  }
  const a = points[Math.max(0, n - 1)], b = points[n];
  if (!n || !b || a[1] === b[1] || stepped(pd)) return a[1];
  const from = toNorm(pd, a[1]);
  return fromNorm(pd, from + (toNorm(pd, b[1]) - from) * (beat - a[0]) / (b[0] - a[0]));
}

/** A line ready to play: the engine's id of the module, the knob, and the points. */
export interface PlayedLine { module: string; pd: ParamDef; points: Line }

/** Every line of a patch as the engine plays it, with sub-patches opened up (see songEnginePatch). */
export const linesOf = (p: Patch): PlayedLine[] => p.modules.flatMap(m => (m.auto
  ? defOf(m).params.flatMap(pd => (m.auto![pd.id]?.length && canAutomate(pd) ? [{ module: m.id, pd, points: m.auto![pd.id] }] : [])) : []));

// ---------------------------------------------------------------------------------------------------
// Reading and changing lines

/** The inner module and knob that a knob of a sub-patch shows, if it does. */
function shownBy(m: ModuleState, param: string) {
  const k = isSub(m) ? m.sub.knobs.find(x => x.id === param) : undefined, inner = k && m.sub!.patch.modules.find(x => x.id === k.m);
  return k && inner ? { inner, param: k.p } : undefined;
}

/** The line of a module's knob, if it has one. That of a knob on a sub-patch is kept inside, with the module whose knob it is in the end. */
export function lineOf(m: ModuleState, param: string): Line | undefined {
  const shown = shownBy(m, param);
  return shown ? lineOf(shown.inner, shown.param) : m.auto?.[param];
}

/** Points in order and within what the knob and a song allow. */
export const tidyLine = (points: Line, pd: ParamDef): Line => points
  .map(([beat, value]): LanePoint => [clamp(beat, 0, MAX_BEAT), clamp(value, pd.min, pd.max)])
  .sort((a, b) => a[0] - b[0]).slice(0, MAX_LANE_POINTS);

function moduleWithLine(m: ModuleState, param: string, points: Line): ModuleState {
  const shown = shownBy(m, param);
  if (shown) return { ...m, sub: { ...m.sub!, patch: withLine(m.sub!.patch, shown.inner.id, shown.param, points) } };
  const pd = defOf(m).params.find(x => x.id === param);
  if (isSub(m) || !pd || !canAutomate(pd)) return m;
  const { auto, ...rest } = m, { [param]: _old, ...others } = auto ?? {};
  const next = points.length ? { ...others, [param]: tidyLine(points, pd) } : others;
  return Object.keys(next).length ? { ...rest, auto: next } : rest;
}

/** The patch with another line for a knob of module mid; no points take it away. A knob that cannot have one is left alone. */
export const withLine = (p: Patch, mid: string, param: string, points: Line): Patch =>
  ({ ...p, modules: p.modules.map(m => (m.id === mid ? moduleWithLine(m, param, points) : m)) });

/** A module with fn done to it and, in a sub-patch, to every module inside. */
function deep(m: ModuleState, fn: (m: ModuleState) => ModuleState): ModuleState {
  const next = fn(m);
  return isSub(next) ? { ...next, sub: { ...next.sub, patch: { ...next.sub.patch, modules: next.sub.patch.modules.map(x => deep(x, fn)) } } } : next;
}

// ---------------------------------------------------------------------------------------------------
// Leaving the song and coming back

/** A module as saved, without its lines. */
function dropAuto<T extends object>(m: T): T {
  if (!('auto' in m)) return m;
  const { auto: _auto, ...rest } = m;
  return rest as T;
}

/** A module without any line, inside it either: for taking it out of its song, where a line means nothing. */
export const moduleWithoutLines = (m: ModuleState): ModuleState => deep(m, x => {
  const bare = dropAuto(x);
  return bare.missing ? { ...bare, missing: { ...bare.missing, module: dropAuto(bare.missing.module) } } : bare;
});

/** An instrument without its lines. */
export const withoutLines = (p: Patch): Patch => ({ ...p, modules: p.modules.map(moduleWithoutLines) });

/** Whether any knob of an instrument has a line. */
export const hasLines = (p: Patch): boolean => p.modules.some(m => !!m.auto || (isSub(m) && hasLines(m.sub.patch)));

/** An instrument with every line changed by fn, which gets the knob it is of. */
export const mapLines = (p: Patch, fn: (points: Line, pd: ParamDef) => Line): Patch => (!hasLines(p) ? p : {
  ...p, modules: p.modules.map(m => deep(m, x => {
    if (!x.auto) return x;
    const { params } = defOf(x);
    return { ...x, auto: Object.fromEntries(Object.entries(x.auto).map(([k, points]) => { const pd = params.find(q => q.id === k); return [k, pd ? fn(points, pd) : points]; })) };
  })),
});

/** An instrument with every point of its lines changed by fn. */
export const mapPoints = (p: Patch, fn: (point: LanePoint) => LanePoint): Patch => mapLines(p, points => points.map(fn));

const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** The lines in saved data of unknown shape, of knobs that are there and can have one; undefined for none. */
export function sanitizeLines(x: unknown, params: readonly ParamDef[]): ModuleState['auto'] {
  if (!x || typeof x !== 'object') return undefined;
  const out: Record<string, Line> = {};
  for (const pd of params) {
    const points = (x as Record<string, unknown>)[pd.id];
    if (!Array.isArray(points) || !canAutomate(pd)) continue;
    const good = points.flatMap((q): LanePoint[] => (Array.isArray(q) && isNumber(q[0]) && isNumber(q[1]) ? [[q[0], q[1]]] : []));
    if (good.length) out[pd.id] = tidyLine(good, pd);
  }
  return Object.keys(out).length ? out : undefined;
}
