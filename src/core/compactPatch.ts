// The short form of an instrument, for share links.
import { defOf } from './subpatch';
import type { Patch } from './types';

/** The patch without default knob values, which loading fills in again (see sanitize). */
export function compactPatch(p: Patch): Patch {
  return {
    ...p,
    modules: p.modules.map(m => {
      const defs = defOf(m).params;
      const params = Object.fromEntries(Object.entries(m.params).filter(([k, v]) => defs.find(d => d.id === k)?.def !== v));
      return { ...m, params };
    }),
    cables: p.cables,
  };
}
