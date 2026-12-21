// SCENES with lines: when Morph, A or B of a SCENES module follows a line, the knobs it stores move with it while the song plays, as they
// would by turning Morph (morphScenes in core/scenes.ts), but without changing the song. This works out beforehand which knobs those are,
// where the engine has them, and what each scene holds for them; audio/automation.ts then puts them in place at every tick.
import { canAutomate, lineOf } from './automation';
import { isScenes, sceneable, slotsOf } from './scenes';
import { engineId, type Song } from './song';
import { defOf } from './subpatch';
import { levels } from './subPath';
import { knobAt } from './trackLines';
import type { ParamDef } from './types';

/** A knob that a SCENES module moves: the engine's id of its module, the knob, and its value in each scene (undefined where none was stored). */
export interface SceneTarget { module: string; pd: ParamDef; slots: readonly (number | undefined)[] }

/** A SCENES module with a line on Morph, A or B, as the engine plays it. own: the values of those three knobs in the song. */
export interface PlayedScene { module: string; own: { a: number; b: number; morph: number }; targets: readonly SceneTarget[] }

/**
 * Every SCENES module with a line on one of its own knobs, in the tracks that are on. Knobs with a line of their own are left out: their
 * line goes before the morph. So are knobs that cannot have a line (canAutomate): a line on Morph leaves them where they are.
 */
export function playedScenes(s: Song): PlayedScene[] {
  return s.tracks.filter(t => !t.off).flatMap(t => levels(t.instrument).flatMap(({ patch, path }) => patch.modules.flatMap((sm): PlayedScene[] => {
    if (!isScenes(sm) || !(['a', 'b', 'morph'] as const).some(k => sm.auto?.[k]?.length)) return [];
    const slots = slotsOf(sm);
    // Knobs that cannot follow a line, as they build their module again, wait for the song to change them, as with lines
    const targets = patch.modules.flatMap(m => (isScenes(m) ? [] : defOf(m).params.filter(pd => sceneable(pd) && canAutomate(pd)).flatMap((pd): SceneTarget[] => {
      const values = slots.map(sc => sc?.[m.id]?.[pd.id]);
      if (values.every(v => v === undefined) || lineOf(m, pd.id)) return [];
      const place = knobAt(path, m, pd.id);
      return [{ module: engineId(t.id, place.module), pd: { ...pd, id: place.param }, slots: values }];
    })));
    const own = (k: string, def: number) => sm.params[k] ?? def;
    return [{ module: engineId(t.id, path.prefix + sm.id), own: { a: own('a', 1), b: own('b', 2), morph: own('morph', 0) }, targets }];
  })));
}

/**
 * Where a SCENES module puts a knob it stores, for the values of its Morph, A and B, as morphScenes does: a knob only one of the two
 * scenes stored takes that scene's value, and one neither stored stays where it is (undefined).
 */
export function sceneValue(target: SceneTarget, a: number, b: number, morph: number, between: (pd: ParamDef, x: number, y: number, t: number) => number): number | undefined {
  const va = target.slots[Math.round(a) - 1], vb = target.slots[Math.round(b) - 1];
  const from = va ?? vb, to = vb ?? from;
  return from === undefined || to === undefined ? undefined : between(target.pd, from, to, morph);
}
