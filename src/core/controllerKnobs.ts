// The knobs of an instrument that the knobs of a MIDI controller move: those the user chose, and for the rest the ones
// that change the sound most. The choices are kept with the modules (ModuleState.ctl), so they go along with the instrument.
import { isToggle } from './params';
import { defOf } from './subpatch';
import { levels, mapLevels, SubPath } from './subPath';
import type { ModuleState, ModType, ParamDef, Patch } from './types';

/** How many knobs an instrument offers to a controller. */
export const CONTROLLER_KNOBS = 8;

/** A knob of the instrument. at: the sub-patch it is in; chosen: by the user, rather than suggested. */
export interface KnobSpot { at: SubPath; module: ModuleState; param: ParamDef; chosen: boolean }

/** The knobs worth having at hand, the best first. ALL stands for every knob of a module, in the order of its panel. */
const ALL = '*';
const BEST: readonly (readonly [ModType, string])[] = [
  ['vcf', 'cutoff'], ['svf', 'cutoff'], ['vcf', 'res'], ['svf', 'res'],
  // The knobs shown on a sub-patch, and those of a script, are there because someone picked them
  ['sub', ALL],
  ['wave', 'pos'], ['wave', 'warp'], ['macro', 'timbre'], ['macro', 'morph'], ['macro', 'harm'], ['fold', 'fold'],
  ['kit', 'tone'], ['kit', 'decay'], ['kit', 'tune'],
  ['grain', 'pos'], ['grain', 'size'], ['grain', 'density'], ['sampler', 'start'], ['sampler', 'end'],
  ['adsr', 'a'], ['adsr', 'd'], ['adsr', 's'], ['adsr', 'r'],
  ['delay', 'mix'], ['ddl', 'mix'], ['plate', 'wet'], ['room', 'wet'], ['chorus', 'mix'],
  ['lfo', 'rate'], ['lfo', 'amp'], ['vco', 'pw'], ['macro', 'decay'], ['ring', 'mix'],
  ['delay', 'fb'], ['ddl', 'fb'], ['plate', 'decay'], ['room', 'decay'], ['chorus', 'depth'], ['vcf', 'drive'], ['fold', 'drive'],
  ['kick', 'tune'], ['kick', 'decay'], ['snare', 'tune'], ['snare', 'decay'], ['hat', 'tune'], ['hat', 'decay'],
  ['turing', 'change'], ['scenes', 'morph'], ['script', ALL], ['noise', 'level'], ['vco', 'fine'], ['wave', 'fine'],
];

/** Suggests knobs, each once: the best of the first module of each type, then of the second, and so on. */
function* suggestions(p: Patch): Generator<KnobSpot> {
  const modules = p.modules.filter(m => !m.bypass), of = (t: ModType) => modules.filter(m => m.type === t);
  const most = Math.max(0, ...BEST.map(([t]) => of(t).length));
  for (let round = 0; round < most; round++) {
    for (const [type, id] of BEST) {
      const module = of(type)[round];
      if (!module) continue;
      for (const param of defOf(module).params) {
        if (id === ALL ? !isToggle(param) : param.id === id) yield { at: SubPath.ROOT, module, param, chosen: false };
      }
    }
  }
}

/** The knob that each knob of a controller moves, from the first on; undefined for one with nothing to move. */
export function controllerKnobs(root: Patch): (KnobSpot | undefined)[] {
  const out: (KnobSpot | undefined)[] = Array.from({ length: CONTROLLER_KNOBS }, () => undefined);
  for (const { path, patch } of levels(root)) for (const module of patch.modules) for (const [id, n] of Object.entries(module.ctl ?? {})) {
    const param = defOf(module).params.find(x => x.id === id);
    if (param && n <= out.length) out[n - 1] ??= { at: path, module, param, chosen: true };
  }
  for (const s of suggestions(root)) {
    const free = out.findIndex(x => !x);
    if (free < 0) break;
    // One the user chose has its place, and one learned from a controller is moved by that
    if (!s.module.ctl?.[s.param.id] && !s.module.midi?.[s.param.id]) out[free] = s;
  }
  return out;
}

/** Module m with its chosen knobs replaced; without any, it looks as it did before. */
function withCtl({ ctl: _old, ...m }: ModuleState, ctl: Record<string, number>): ModuleState {
  return Object.keys(ctl).length ? { ...m, ctl } : m;
}

/** The instrument with a knob of module mid, in the sub-patch at `at`, moved by knob n (from 1) of a controller; 0 leaves it to be suggested. */
export function chooseKnob(root: Patch, at: SubPath, mid: string, param: string, n: number): Patch {
  const without = (keep: (id: string, x: number, m: ModuleState) => boolean) => (p: Patch): Patch => ({
    ...p, modules: p.modules.map(m => (m.ctl ? withCtl(m, Object.fromEntries(Object.entries(m.ctl).filter(([id, x]) => keep(id, x, m)))) : m)),
  });
  const cleared = n ? mapLevels(root, without((_, x) => x !== n)) : root;
  return at.update(cleared, p => {
    const q = without((id, _, m) => !(m.id === mid && id === param))(p);
    return n ? { ...q, modules: q.modules.map(m => (m.id === mid ? withCtl(m, { ...m.ctl, [param]: n }) : m)) } : q;
  });
}

/** Keeps the choices that name a real knob, or undefined if none do. */
export function sanitizeCtl(x: unknown, params: Record<string, number>): ModuleState['ctl'] {
  if (!x || typeof x !== 'object') return undefined;
  const kept = Object.entries(x as Record<string, unknown>).filter((e): e is [string, number] =>
    e[0] in params && Number.isInteger(e[1]) && (e[1] as number) >= 1 && (e[1] as number) <= CONTROLLER_KNOBS);
  return kept.length ? Object.fromEntries(kept) : undefined;
}
