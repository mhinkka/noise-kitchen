// Polyphonic cables: how many channels (voices) each cable carries. A cable is polyphonic when it comes
// from a poly output, such as KEYS P.V/Oct, or from a module running several voices. Modules marked
// poly run one voice per channel of their widest input, some only while a button of theirs is on (polyWhen); every other module receives the sum of the voices.
import { getDef } from '../modules';
import { defOf } from './subpatch';
import type { Patch } from './types';

/** The most voices a poly cable carries. */
export const MAX_VOICES = 8;

/** The channel layout of a patch: voices per module, channels per output and input. */
export interface PolyLayout {
  /** How many voices a module runs: 1 for ordinary modules and for poly modules fed only mono cables. */
  voices(moduleId: string): number;
  /** How many channels an output carries. */
  outChannels(moduleId: string, port: string): number;
  /** How many channels an input takes: a poly module's inputs take one per voice, one that takes a cable apart as many as it says or the widest cable beside it carries, every other input one. */
  inChannels(moduleId: string, port: string): number;
}

/**
 * The jacks that carry several channels now, by module, each as "port:i" or "port:o" with a space around it: outputs that send them, and inputs that a cable brings them to. They look
 * different on the panels. Text, so that a panel sees at once whether its own have changed.
 */
export function wideJacks(p: Patch, { outChannels }: Pick<PolyLayout, 'outChannels'>): Map<string, string> {
  const out = new Map<string, Set<string>>(), add = (m: string, jack: string) => out.set(m, (out.get(m) ?? new Set()).add(jack));
  for (const m of p.modules) for (const o of defOf(m).outputs) if (outChannels(m.id, o.id) > 1) add(m.id, `${o.id}:o`);
  for (const c of p.cables) if (outChannels(c.from.m, c.from.p) > 1) add(c.to.m, `${c.to.p}:i`);
  return new Map([...out].map(([m, jacks]) => [m, ` ${[...jacks].join(' ')} `]));
}

/**
 * Works out the channel layout of a patch. Voice counts spread along the cables: a poly module runs as
 * many voices as the widest cable into it, and its outputs then carry that many channels on to the next
 * module. Counts only ever grow, and are capped at MAX_VOICES, so feedback loops settle.
 */
export function polyLayout(p: Patch): PolyLayout {
  const types = new Map(p.modules.map(m => [m.id, m.type])), params = new Map(p.modules.map(m => [m.id, m.params]));
  const voices = new Map<string, number>();
  const isPoly = (id: string) => {
    const t = types.get(id), def = t && getDef(t);
    return !!def?.poly && (!def.polyWhen || (params.get(id)?.[def.polyWhen] ?? 0) >= 0.5);
  };
  const wideInput = (id: string, port: string) => { const t = types.get(id); return t && getDef(t).inputs.find(i => i.id === port)?.poly; };
  const outChannels = (id: string, port: string) => {
    const t = types.get(id);
    if (!t) return 1;
    const def = getDef(t), fixed = def.outputs.find(o => o.id === port)?.poly;
    return (fixed && def.polyWidth?.(params.get(id) ?? {}, port)) ?? fixed ?? (isPoly(id) ? voices.get(id) ?? 1 : 1);
  };
  for (let changed = true; changed;) {
    changed = false;
    for (const c of p.cables) {
      if (!isPoly(c.to.m)) continue;
      const n = Math.min(MAX_VOICES, outChannels(c.from.m, c.from.p));
      if (n > (voices.get(c.to.m) ?? 1)) { voices.set(c.to.m, n); changed = true; }
    }
  }
  /** The channels of the widest cable into a jack. */
  const widest = new Map<string, number>();
  for (const { from, to } of p.cables) { const jack = `${to.m}:${to.p}`; widest.set(jack, Math.max(widest.get(jack) ?? 1, Math.min(MAX_VOICES, outChannels(from.m, from.p)))); }
  const apart = (id: string, port: string) => {
    const t = types.get(id), def = t && getDef(t), by = def?.apartBy?.(port);
    if (!def || !by) return undefined;
    const most = (jacks: readonly string[]) => Math.max(1, ...jacks.map(x => widest.get(`${id}:${x}`) ?? 1));
    // Once taken apart, the inputs that go together are as wide as the widest of them, or its last voices would be lost
    const together = () => def.inputs.map(i => i.id).filter(x => def.apartBy!(x).join() === by.join());
    return most(by) > 1 ? most(together()) : 1;
  };
  return {
    voices: id => voices.get(id) ?? 1,
    outChannels,
    inChannels: (id, port) => wideInput(id, port) ?? apart(id, port) ?? (isPoly(id) ? voices.get(id) ?? 1 : 1),
  };
}
