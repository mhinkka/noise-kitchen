// Copying, pasting and duplicating modules: pure rules. ui/appClipboard.ts keeps what was copied.
import { isKnownType } from '../modules';
import { moduleWithoutLines } from './automation';
import { sanitize, uid } from './patch';
import { defOf } from './subpatch';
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

/** The modules with the given ids, in rack order, with their cables. */
export function makeClip(p: Patch, ids: readonly string[]): Clip {
  const set = new Set(ids);
  return {
    modules: p.modules.filter(m => set.has(m.id)).map(m => ({ ...m, params: { ...m.params } })),
    cables: p.cables.filter(c => set.has(c.from.m) && set.has(c.to.m)),
    inputs: p.cables.filter(c => set.has(c.to.m) && !set.has(c.from.m)),
  };
}

/** A clip read back, checked as an instrument is, or null if it is unusable. Modules of unknown types are left out. */
export function sanitizeClip(x: unknown): Clip | null {
  const c = x as Partial<Clip> | null;
  if (!c || !Array.isArray(c.modules)) return null;
  const list = (y: unknown): Cable[] => (Array.isArray(y) ? y.filter((z: Cable) => z?.from && z.to && [z.from.m, z.from.p, z.to.m, z.to.p].every(v => typeof v === 'string')) : []);
  const own = sanitize({ modules: c.modules.filter(m => isKnownType(m?.type)), cables: list(c.cables) });
  if (!own?.modules.length) return null;
  const has = new Map(own.modules.map(m => [m.id, m]));
  return { modules: own.modules, cables: own.cables, inputs: list(c.inputs).filter(z => has.has(z.to.m) && defOf(has.get(z.to.m)!).inputs.some(i => i.id === z.to.p)) };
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
  const present = new Map(p.modules.map(m => [m.id, m]));
  const cables: Cable[] = clip.cables.map(c => ({ ...c, id: uid('c'), from: { ...c.from, m: map.get(c.from.m)! }, to: { ...c.to, m: map.get(c.to.m)! } }));
  if (withCables) {
    for (const c of clip.inputs) {
      const from = present.get(c.from.m);
      // In another instrument the same id may be another kind of module
      if (from && defOf(from).outputs.some(o => o.id === c.from.p)) cables.push({ ...c, id: uid('c'), from: { ...c.from }, to: { ...c.to, m: map.get(c.to.m)! } });
    }
  }
  const i = after === null ? -1 : p.modules.findIndex(m => m.id === after);
  const at = i < 0 ? p.modules.length : i + 1;
  return {
    patch: { ...p, modules: [...p.modules.slice(0, at), ...modules, ...p.modules.slice(at)], cables: [...p.cables, ...cables] },
    ids: modules.map(m => m.id),
  };
}
