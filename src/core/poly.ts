// Polyphonic cables: how many channels (voices) each cable carries. A cable is polyphonic when it comes
// from a poly output, such as KEYS P.V/Oct, or from a module running several voices. Modules marked
// poly run one voice per channel of their widest input; every other module receives the sum of the voices.
import { getDef } from '../modules';
import type { Patch } from './types';

/** The most voices a poly cable carries. */
export const MAX_VOICES = 8;

/** The channel layout of a patch: voices per module, channels per output and input. */
export interface PolyLayout {
  /** How many voices a module runs: 1 for ordinary modules and for poly modules fed only mono cables. */
  voices(moduleId: string): number;
  /** How many channels an output carries. */
  outChannels(moduleId: string, port: string): number;
  /** How many channels an input takes: a poly module's inputs take one per voice, every other input one. */
  inChannels(moduleId: string, port: string): number;
}

/**
 * Works out the channel layout of a patch. Voice counts spread along the cables: a poly module runs as
 * many voices as the widest cable into it, and its outputs then carry that many channels on to the next
 * module. Counts only ever grow, and are capped at MAX_VOICES, so feedback loops settle.
 */
export function polyLayout(p: Patch): PolyLayout {
  const types = new Map(p.modules.map(m => [m.id, m.type])), params = new Map(p.modules.map(m => [m.id, m.params]));
  const voices = new Map<string, number>();
  const isPoly = (id: string) => { const t = types.get(id); return !!t && !!getDef(t).poly; };
  const outChannels = (id: string, port: string) => {
    const t = types.get(id);
    if (!t) return 1;
    const def = getDef(t), fixed = def.outputs.find(o => o.id === port)?.poly;
    return (fixed && def.polyWidth?.(params.get(id) ?? {})) ?? fixed ?? (isPoly(id) ? voices.get(id) ?? 1 : 1);
  };
  for (let changed = true, round = 0; changed && round < MAX_VOICES + 2; round++) {
    changed = false;
    for (const c of p.cables) {
      if (!isPoly(c.to.m)) continue;
      const n = Math.min(MAX_VOICES, outChannels(c.from.m, c.from.p));
      if (n > (voices.get(c.to.m) ?? 1)) { voices.set(c.to.m, n); changed = true; }
    }
  }
  return {
    voices: id => voices.get(id) ?? 1,
    outChannels,
    inChannels: id => (isPoly(id) ? voices.get(id) ?? 1 : 1),
  };
}
