// The lines of a track's instrument, as the tracks view lists them: one for each automated knob, also those inside sub-patches.
import { lineOf, withLine, type Line } from './automation';
import { updateInstrument, type Song } from './song';
import { defOf, isSub } from './subpatch';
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

/** The song with other points for a knob of a track; none take its line away. */
export function putLine(s: Song, trackId: string, { module, param }: KnobPlace, points: Line): Song {
  const ids = module.split('/'), id = ids.pop()!;
  return updateInstrument(s, trackId, p => SubPath.of(ids).update(p, q => withLine(q, id, param, points)));
}
