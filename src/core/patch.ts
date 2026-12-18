// Creating, copying and validating patches.
import { MODULES, getDef } from '../modules';
import type { Cable, ModType, ModuleState, Patch } from './types';

/** Colors given to new cables in turn. */
export const CABLE_COLORS = ['#e8423f', '#f2b134', '#3fb950', '#3d8bfd', '#b15cff', '#ff7ab6', '#2ec4e6'];

/** A short random id with a readable prefix, e.g. "vco-k3j9a". */
export const uid = (prefix: string) => prefix + '-' + Math.random().toString(36).slice(2, 7);

/** A new module of the given type with default settings, overridden by `over`. */
export function makeModule(type: ModType, id = uid(type), over: Record<string, number> = {}): ModuleState {
  const params: Record<string, number> = {};
  for (const p of getDef(type).params) params[p.id] = p.def;
  return { id, type, params: { ...params, ...over } };
}

/** A copy of the patch in which every module and cable has a new id, so it never collides with the one it replaces. */
export function freshIds(p: Patch): Patch {
  const map = new Map(p.modules.map(m => [m.id, uid(m.type)]));
  return {
    modules: p.modules.map(m => ({ ...m, id: map.get(m.id)!, params: { ...m.params } })),
    cables: p.cables.map(c => ({ ...c, id: uid('c'), from: { ...c.from, m: map.get(c.from.m)! }, to: { ...c.to, m: map.get(c.to.m)! } })),
  };
}

/** Builds a patch from module states and [from, port, to, port, color index] wire tuples. */
export function buildPatch(modules: ModuleState[], wires: [string, string, string, string, number][]): Patch {
  return {
    modules,
    cables: wires.map(([fm, fp, tm, tp, c], i): Cable =>
      ({ id: 'c' + i, from: { m: fm, p: fp }, to: { m: tm, p: tp }, color: CABLE_COLORS[c % CABLE_COLORS.length] })),
  };
}

/** The starting rack. wired=false leaves the five tutorial connections for the user to patch. */
export function tutorialPatch(wired: boolean): Patch {
  const modules = [
    makeModule('keys', 'keys1'),
    makeModule('vco', 'vco1'),
    makeModule('vcf', 'vcf1', { cutoff: 320, res: 0.35, cv: wired ? 0.45 : 0 }),
    makeModule('adsr', 'adsr1', { a: 0.005, d: 0.35, s: 0.45, r: 0.6 }),
    makeModule('vca', 'vca1'),
    makeModule('audio', 'out1'),
    makeModule('seq', 'seq1'),
    makeModule('lfo', 'lfo1', { rate: 0.3, amp: 0.5 }),
    makeModule('delay', 'dly1'),
    makeModule('scope', 'scope1'),
  ];
  if (!wired) return { modules, cables: [] };
  // The wired voice keeps only the modules it uses; SEQ-8, LFO and DELAY are there to explore in the unwired one
  const used = modules.filter(m => !['seq1', 'lfo1', 'dly1'].includes(m.id));
  return buildPatch(used, [
    ['keys1', 'voct', 'vco1', 'voct', 1],
    ['vco1', 'saw', 'vcf1', 'in', 0],
    ['vcf1', 'lpf', 'vca1', 'in', 3],
    ['vca1', 'out', 'out1', 'l', 2],
    ['keys1', 'gate', 'adsr1', 'gate', 4],
    ['adsr1', 'env', 'vca1', 'cv', 1],
    ['adsr1', 'env', 'vcf1', 'cutoff', 1],
    ['vca1', 'out', 'scope1', 'ch1', 6],
    ['adsr1', 'env', 'scope1', 'ch2', 5],
  ]);
}

/** Repairs a patch loaded from storage or a file so it only references known modules and ports. Returns null if it is not a patch. */
export function sanitize(x: unknown): Patch | null {
  const p = x as Patch;
  if (!p || !Array.isArray(p.modules) || !Array.isArray(p.cables)) return null;
  const modules = p.modules
    .filter(m => m && typeof m.id === 'string' && m.type in MODULES)
    .map(m => {
      const ms = makeModule(m.type, m.id, Object.fromEntries(Object.entries(m.params || {}).filter(([, v]) => typeof v === 'number')));
      return typeof m.sample === 'string' && m.sample ? { ...ms, sample: m.sample.slice(0, 80) } : ms;
    });
  const byId = new Map(modules.map(m => [m.id, m]));
  const cables = p.cables.filter(c => {
    const a = byId.get(c?.from?.m), b = byId.get(c?.to?.m);
    return a && b && getDef(a.type).outputs.some(o => o.id === c.from.p) && getDef(b.type).inputs.some(o => o.id === c.to.p);
  });
  return { modules, cables };
}
