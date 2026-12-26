// The lines of a track's knobs that go along with its clips: a clip that is moved or copied takes the stretch of each line that lies under it, so that a
// filter sweep stays with its notes. Nothing else changes: the place a clip leaves keeps the value the line had just before it, and what lies under clips
// that stay is left as it is. Pure rules; the seams are those of rearranged bars (core/rearrange.ts). See decision 132.
import type { Line } from './automation';
import { MAX_LANE_POINTS } from './lanes';
import { isMixPlace, mixParamDef, mixValue } from './mixLines';
import { rearrangedLine, type Piece } from './rearrange';
import type { Clip, Song, Track } from './song';
import { defOf } from './subpatch';
import { levels } from './subPath';
import { knobKey, linesOfTrack, putLine, type KnobPlace } from './trackLines';
import type { ParamDef, Patch } from './types';

/** Slack for comparing beats. */
const HAIR = 1e-6;
const near = (a: number, b: number) => Math.abs(a - b) < HAIR;

/** The lines of the track that clips come from. modules: those of its instrument, as [id, type], as its knobs mean the same only in one built alike. */
export interface LineSource { modules: readonly (readonly [string, string])[]; lines: readonly (KnobPlace & { points: Line })[] }

/** What a copy of a clip brings along: the lines of where it was made, and the beat it started at there. */
export interface Brought { source: LineSource; from: number }

const modulesOf = (p: Patch) => levels(p).flatMap(({ patch, path }) => patch.modules.map(m => [path.prefix + m.id, m.type] as const));

/** The lines that a source has for an instrument with these modules: those of the mix, and if it is built alike, as a duplicated track is, those of the same knobs, whose modules have other ids there. */
function linesFor({ modules, lines }: LineSource, there: LineSource['modules']): LineSource['lines'] {
  const alike = modules.length === there.length && modules.every(([, type], i) => type === there[i][1]);
  return lines.flatMap(l => {
    if (isMixPlace(l)) return [l];
    const i = alike ? modules.findIndex(([id]) => id === l.module) : -1;
    return i < 0 ? [] : [{ ...l, module: there[i][0] }];
  });
}

/** The lines of a track for clips that leave it, or undefined if it has none. span: only what lies between two beats, for keeping it elsewhere. */
export function lineSource(t: Track, span?: { start: number; end: number }): LineSource | undefined {
  const lines = linesOfTrack(t);
  if (!lines.length) return undefined;
  const cut = (points: Line, pd: ParamDef) => (span ? rearrangedLine(points, pd, [{ at: span.start, end: span.end, from: span.start, to: span.end }]) : points);
  return { modules: modulesOf(t.instrument), lines: lines.map(({ module, param, points, pd }) => ({ module, param, points: cut(points, pd) })) };
}

/** What a knob of a track is, and the value it has by itself. */
function knobOf(s: Song, t: Track, k: KnobPlace): { pd: ParamDef; value: number } | undefined {
  if (isMixPlace(k)) { const pd = mixParamDef(k), value = mixValue(s, t.id, k); return pd && value !== undefined ? { pd, value } : undefined; }
  for (const { patch, path } of levels(t.instrument)) {
    const m = patch.modules.find(x => path.prefix + x.id === k.module), pd = m && defOf(m).params.find(x => x.id === k.param);
    if (m && pd) return { pd, value: m.params[k.param] ?? pd.def };
  }
  return undefined;
}

/** A clip that comes to a place on a track, from a beat on the track its lines are of. */
interface Coming { at: number; end: number; from: number; lines: LineSource['lines']; here: boolean }
interface Span { start: number; end: number }
const spanOf = (c: Clip): Span => ({ start: c.start, end: c.start + c.length });
const holds = ({ start, end }: Span, beat: number) => beat >= start && beat < end;

/** A line of a track after clips came and left. own: the line it has, if it has one. */
function carried(own: Line | undefined, { pd, value }: { pd: ParamDef; value: number }, key: string, coming: readonly Coming[], left: readonly Span[], stay: readonly Span[]): Line {
  // One drawn for these clips alone goes with them as a whole
  const by = coming[0] && coming[0].at - coming[0].from;
  if (own && coming.length && coming.length === left.length && coming.every(c => c.here && near(c.at - c.from, by)) && own.every(([b]) => left.some(l => b >= l.start - HAIR && b <= l.end + HAIR))) {
    const all = [...left, ...coming.map(c => ({ start: c.at, end: c.end }))], start = Math.min(...all.map(x => x.start)), end = Math.max(...all.map(x => x.end));
    if (!stay.some(x => x.start < end - HAIR && x.end > start + HAIR)) return own.map(([b, v]) => [b + by, v] as const).map(([b, v]) => [Math.round(b * 1e6) / 1e6, v]);
  }
  // One of clips that all went to another track went with them
  if (own && !coming.length && !stay.length && own.every(([b]) => left.some(l => b >= l.start - HAIR && b <= l.end + HAIR))) return [];
  const base: Line = own ?? [[0, value]];
  const lands = coming.map(c => ({ ...c, line: c.here ? base : c.lines.find(l => knobKey(l) === key)?.points }));
  const cuts = [...new Set([0, ...lands.flatMap(c => [c.at, c.end]), ...left.flatMap(l => [l.start, l.end]), ...stay.flatMap(l => [l.start, l.end])])].sort((a, b) => a - b);
  const pieces: Piece[] = [];
  cuts.forEach((at, i) => {
    const end = cuts[i + 1] ?? Infinity, middle = Number.isFinite(end) ? (at + end) / 2 : at + 1;
    if (end - at < HAIR) return;
    const here = lands.filter(c => middle >= c.at && middle < c.end), land = here.reverse().find(c => c.line);
    const gone = !here.length && left.some(l => holds(l, middle)) && !stay.some(l => holds(l, middle));
    const from = land ? at - land.at + land.from : at, line = land?.line ?? base, last = pieces[pieces.length - 1];
    if (gone) { if (last && last.from === undefined) last.end = end; else pieces.push({ at, end, to: 0 }); }
    else if (last?.from !== undefined && last.line === line && near(last.to, from)) { last.end = end; last.to = from + end - at; }
    else pieces.push({ at, end, from, to: from + end - at, line });
  });
  return rearrangedLine(base, pd, pieces);
}

/**
 * The song after clips were moved or copied, with their lines gone along. before: the song as it was, whose lines count; after: the same with the clips in
 * their new places. brought: what clips that are new bring, by their ids. A clip whose length changed was not moved but trimmed. A line of the mix goes
 * to any track, one of an instrument's knob only to a track whose instrument is built alike.
 */
export function linesCarried(before: Song, after: Song, brought: ReadonlyMap<string, Brought> = new Map()): Song {
  const was = new Map(before.tracks.flatMap(t => t.clips.map(c => [c.id, { track: t, clip: c }] as const)));
  const sources = new Map<string, LineSource | undefined>(), sourceOf = (t: Track) => { if (!sources.has(t.id)) sources.set(t.id, lineSource(t)); return sources.get(t.id); };
  const coming = new Map<string, Coming[]>(), left = new Map<string, Span[]>(), stay = new Map<string, Span[]>();
  const there = new Map(after.tracks.map(t => [t.id, modulesOf(t.instrument)] as const));
  const add = <T>(m: Map<string, T[]>, id: string, x: T) => { const all = m.get(id); if (all) all.push(x); else m.set(id, [x]); };
  for (const t of after.tracks) {
    for (const c of t.clips) {
      const old = was.get(c.id), to = spanOf(c), here = old?.track.id === t.id;
      if (old ? here && old.clip.start === c.start : !brought.has(c.id)) { add(stay, t.id, to); continue; }
      if (old && !near(old.clip.length, c.length)) { add(stay, t.id, to); continue; }
      if (old) add(left, old.track.id, spanOf(old.clip));
      const source = old ? sourceOf(old.track) : brought.get(c.id)!.source, from = old ? old.clip.start : brought.get(c.id)!.from;
      add(coming, t.id, { at: to.start, end: to.end, from, here, lines: source && !here ? linesFor(source, there.get(t.id)!) : [] });
    }
  }
  let next = after;
  for (const t of before.tracks) {
    const comes = coming.get(t.id) ?? [], leaves = left.get(t.id) ?? [];
    if (!comes.length && !leaves.length) continue;
    const mine = linesOfTrack(t), places = new Map<string, KnobPlace>([...mine, ...comes.flatMap(c => c.lines)].map(l => [knobKey(l), { module: l.module, param: l.param }]));
    for (const [key, place] of places) {
      const own = mine.find(l => knobKey(l) === key)?.points, knob = knobOf(before, t, place);
      if (!knob) continue;
      const points = carried(own, knob, key, comes, leaves, stay.get(t.id) ?? []);
      // Without a line of its own, one that does nothing is none
      if (points.length > MAX_LANE_POINTS || (!own && points.every(p => p[1] === knob.value))) continue;
      next = putLine(next, t.id, place, points);
    }
  }
  return next;
}

/** What is brought by clips that are put somewhere, by their ids. */
export const broughtBy = (placed: readonly { clip: Clip; brings?: Brought }[]) => new Map(placed.flatMap(p => (p.brings ? [[p.clip.id, p.brings] as const] : [])));

/** Clips with what copies of them bring along from the song they are in. */
export function bringing<P extends { trackId: string; clip: Clip }>(s: Song, placed: readonly P[]): (P & { brings?: Brought })[] {
  const sources = new Map(s.tracks.map(t => [t.id, lineSource(t)] as const));
  return placed.map(p => { const source = sources.get(p.trackId); return source ? { ...p, brings: { source, from: p.clip.start } } : p; });
}

/** Lines read back from storage, or undefined if they are unusable. What a knob cannot take is dropped as they are put on it. */
export function sanitizeSource(x: unknown): LineSource | undefined {
  const { modules, lines } = (x ?? {}) as { modules?: unknown; lines?: unknown }, isPair = (m: unknown): m is [string, string] => Array.isArray(m) && typeof m[0] === 'string' && typeof m[1] === 'string';
  if (!Array.isArray(modules) || !modules.every(isPair) || !Array.isArray(lines)) return undefined;
  const good = (lines as Record<string, unknown>[]).flatMap(l => {
    const points = Array.isArray(l?.points) ? (l.points as unknown[]).filter((p): p is [number, number] => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])) : [];
    return typeof l?.module === 'string' && typeof l.param === 'string' && points.length ? [{ module: l.module, param: l.param, points }] : [];
  });
  return good.length ? { modules, lines: good } : undefined;
}
