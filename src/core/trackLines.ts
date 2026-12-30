// The lines of a track, as the tracks view lists them: its volume's and pan's (core/mixLines.ts), then one for each automated knob of its
// instrument, also those inside sub-patches.
import { lineOf, withLine, type Line } from './automation';
import { isMixPlace, mixLineOf, mixLinesOf, mixValue, putMixLine } from './mixLines';
import { updateInstrument, type Song, type Track } from './song';
import { defOf, flatten, isSub } from './subpatch';
import { levels, SubPath } from './subPath';
import type { ModuleState, ParamDef, Patch } from './types';

/** Where a knob is: its module, by the path of ids from the rack that flatten makes, as "sub1/vcf", and its parameter. */
export interface KnobPlace { module: string; param: string }

/** A line of a track. */
export interface TrackLine extends KnobPlace {
  pd: ParamDef;
  points: Line;
  /** The module and the knob, after the sub-patches around them. */
  name: string;
}

/** What names a knob among those of an instrument. */
export const knobKey = (k: KnobPlace) => `${k.module}:${k.param}`;

/** Where the knob is that a knob of module m sets: its own, or for one on a sub-patch, the one inside. */
export function knobPlace(m: ModuleState, param: string): KnobPlace {
  const shown = isSub(m) ? m.sub.knobs.find(k => k.id === param) : undefined, inner = shown && m.sub!.patch.modules.find(x => x.id === shown.m);
  if (!shown || !inner) return { module: m.id, param };
  const at = knobPlace(inner, shown.p);
  return { ...at, module: `${m.id}/${at.module}` };
}

/** Where the knob is that a knob of module m sets, for a module of the patch that a path leads to. */
export function knobAt(path: SubPath, m: ModuleState, param: string): KnobPlace {
  const k = knobPlace(m, param);
  return { ...k, module: path.prefix + k.module };
}

/** Every line of an instrument, in the order of its modules. Knobs that go by the same name are numbered. */
export function trackLines(p: Patch): TrackLine[] {
  const lines = levels(p).flatMap(({ patch, path }) => patch.modules.flatMap(m => (m.auto && !isSub(m) ? defOf(m).params : []).flatMap(pd => {
    const points = lineOf(m, pd.id);
    return points ? [{ module: path.prefix + m.id, param: pd.id, pd, points, name: [...path.names(p), `${defOf(m).name} ${pd.label}`].join(' › ') }] : [];
  })));
  const seen = new Map<string, number>();
  return lines.map(l => {
    const n = (seen.get(l.name) ?? 0) + 1;
    seen.set(l.name, n);
    return n > 1 ? { ...l, name: `${l.name} ${n}` } : l;
  });
}

/** Every line of a track: those of its mix first, then its instrument's. */
export const linesOfTrack = (t: Track): TrackLine[] => [...mixLinesOf(t), ...trackLines(t.instrument)];

/** The value that the knob of a line has by itself, while nothing moves it. */
export const ownValueOf = (s: Song, t: Track, l: TrackLine) =>
  (isMixPlace(l) ? mixValue(s, t.id, l) : flatten(t.instrument).modules.find(m => m.id === l.module)?.params[l.param]) ?? l.pd.def;

/** The line of a knob of a track, or of the master volume, if it has one. */
export function lineAtPlace(s: Song, trackId: string, k: KnobPlace): Line | undefined {
  if (isMixPlace(k)) return mixLineOf(s, trackId, k);
  const t = s.tracks.find(x => x.id === trackId);
  return t && trackLines(t.instrument).find(l => knobKey(l) === knobKey(k))?.points;
}

/** The song with other points for a knob of a track, or of the master volume (whatever the track); none take its line away. */
export function putLine(s: Song, trackId: string, place: KnobPlace, points: Line): Song {
  if (isMixPlace(place)) return putMixLine(s, trackId, place, points);
  const { module, param } = place, ids = module.split('/'), id = ids.pop()!;
  return updateInstrument(s, trackId, p => SubPath.of(ids).update(p, q => withLine(q, id, param, points)));
}
