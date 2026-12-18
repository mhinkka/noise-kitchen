// The stored form of scenes (see core/scenes.ts): plain data with no other dependencies, so the patch
// format, the clipboard and sub-patches can check and rename it without importing the scene logic.
import type { ModuleState } from './types';

/** Knob values by module id, then knob id. */
export type Scene = Record<string, Record<string, number>>;

/** How many scenes one SCENES module keeps. */
export const SCENE_SLOTS = 8;

/**
 * The scenes with module ids renamed (for copies and fresh ids). Ids not in the map are kept, so a copied
 * SCENES module still plays the modules it was copied with, or else the originals.
 */
export function renameInScenes(scenes: ModuleState['scenes'], rename: ReadonlyMap<string, string>): ModuleState['scenes'] {
  return scenes?.map(s => s && Object.fromEntries(Object.entries(s).map(([id, knobs]) => [rename.get(id) ?? id, { ...knobs }])));
}

/** A module with the module ids in its scenes renamed, if it has scenes; otherwise the module itself. */
export function withRenamedScenes(m: ModuleState, rename: ReadonlyMap<string, string>): ModuleState {
  return m.scenes ? { ...m, scenes: renameInScenes(m.scenes, rename) } : m;
}

/**
 * Scenes read from storage, a file or a share link: at most SCENE_SLOTS slots, each null or knob values
 * by module and knob, numbers only. Returns undefined when nothing usable is left.
 */
export function sanitizeScenes(x: unknown): ModuleState['scenes'] {
  if (!Array.isArray(x)) return undefined;
  const isObj = (o: unknown): o is Record<string, unknown> => !!o && typeof o === 'object' && !Array.isArray(o);
  const slots = x.slice(0, SCENE_SLOTS).map((s): Scene | null => {
    if (!isObj(s)) return null;
    const scene: Scene = {};
    for (const [id, knobs] of Object.entries(s)) {
      if (!isObj(knobs)) continue;
      const nums = Object.entries(knobs).filter(([, v]) => typeof v === 'number' && Number.isFinite(v));
      if (nums.length) scene[id] = Object.fromEntries(nums) as Record<string, number>;
    }
    return scene;
  });
  const last = slots.map(s => !!s).lastIndexOf(true);
  return last < 0 ? undefined : slots.slice(0, last + 1);
}
