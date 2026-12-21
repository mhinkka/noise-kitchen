// Copying, pasting and duplicating modules. The clipboard is kept in this browser's storage, so a copy
// can be pasted into another instrument, in another tab, or after a reload.
import { isKnownType } from '../modules';
import { moduleWithoutLines } from './automation';
import { uid } from './patch';
import { withRenamedScenes } from './sceneData';
import type { Cable, ModuleState, Patch } from './types';

/** Copied modules with their cables. */
export interface Clip {
  /** The modules, in rack order. */
  modules: ModuleState[];
  /** Cables between the copied modules: always pasted with them. */
  cables: Cable[];
  /** Cables into the copied modules from other modules: pasted only "with cables", and only if their source is still there. */
  inputs: Cable[];
}

const KEY = 'modsynth.clip.v1';

/** The modules with the given ids, in rack order, with their cables. */
export function makeClip(p: Patch, ids: readonly string[]): Clip {
  const set = new Set(ids);
  return {
    modules: p.modules.filter(m => set.has(m.id)).map(m => ({ ...m, params: { ...m.params } })),
    cables: p.cables.filter(c => set.has(c.from.m) && set.has(c.to.m)),
    inputs: p.cables.filter(c => set.has(c.to.m) && !set.has(c.from.m)),
  };
}

/** Stores a clip as the clipboard. */
export function writeClip(clip: Clip) {
  try { localStorage.setItem(KEY, JSON.stringify(clip)); } catch { /* storage unavailable or full */ }
}

/** The clipboard, or null if it is empty or unreadable. Modules of unknown types are left out. */
export function readClip(): Clip | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Clip | null;
    if (!c || !Array.isArray(c.modules)) return null;
    const modules = c.modules.filter(m => m && typeof m.id === 'string' && isKnownType(m.type) && m.params && typeof m.params === 'object');
    if (!modules.length) return null;
    const ids = new Set(modules.map(m => m.id));
    const ok = (x: Cable) => x && x.from && x.to && typeof x.from.p === 'string' && typeof x.to.p === 'string';
    return {
      modules,
      cables: (c.cables ?? []).filter(x => ok(x) && ids.has(x.from.m) && ids.has(x.to.m)),
      inputs: (c.inputs ?? []).filter(x => ok(x) && ids.has(x.to.m)),
    };
  } catch {
    return null;
  }
}

/**
 * Adds a clip's modules to a patch, with new ids, right after the module `after` (or at the end).
 * Cables between them always come along; with `withCables`, so do cables into them from modules
 * that are in the patch. Returns the new patch and the new modules' ids.
 */
export function pasteClip(p: Patch, clip: Clip, after: string | null, withCables: boolean): { patch: Patch; ids: string[] } {
  const map = new Map(clip.modules.map(m => [m.id, uid(m.type)]));
  // Copies are not played by the originals' MIDI controls, nor by their lines along the song; a copied SCENES module plays the copies made with it
  const modules = clip.modules.map(m => withRenamedScenes({ ...moduleWithoutLines(m), id: map.get(m.id)!, params: { ...m.params }, midi: undefined, ctl: undefined }, map));
  const present = new Set(p.modules.map(m => m.id));
  const cables: Cable[] = clip.cables.map(c => ({ ...c, id: uid('c'), from: { ...c.from, m: map.get(c.from.m)! }, to: { ...c.to, m: map.get(c.to.m)! } }));
  if (withCables) {
    for (const c of clip.inputs) {
      if (present.has(c.from.m)) cables.push({ ...c, id: uid('c'), from: { ...c.from }, to: { ...c.to, m: map.get(c.to.m)! } });
    }
  }
  const i = after === null ? -1 : p.modules.findIndex(m => m.id === after);
  const at = i < 0 ? p.modules.length : i + 1;
  return {
    patch: { ...p, modules: [...p.modules.slice(0, at), ...modules, ...p.modules.slice(at)], cables: [...p.cables, ...cables] },
    ids: modules.map(m => m.id),
  };
}
