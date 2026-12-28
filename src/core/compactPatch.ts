// The short form of an instrument, for share links.
import { defOf } from './subpatch';
import { TRACK_NOTE } from './transpose';
import type { Patch } from './types';

/** The patch without default knob values, which loading fills in again (see sanitize). The Note button of a sequencer is always told, as one that is missing means a time before there was one. */
export function compactPatch(p: Patch): Patch {
  return {
    ...p,
    modules: p.modules.map(m => {
      const defs = defOf(m).params;
      const params = Object.fromEntries(Object.entries(m.params).filter(([k, v]) => k === TRACK_NOTE || defs.find(d => d.id === k)?.def !== v));
      return { ...m, params };
    }),
    cables: p.cables,
  };
}
