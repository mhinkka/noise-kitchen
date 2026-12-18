// Placeholders for modules this app does not know: a module from a library that is not installed here,
// or from a newer version of the app. Instead of being dropped, such a module loads as a grey MISSING
// panel that keeps everything about it (its settings, and the jacks its cables use), so the patch can
// be saved and shared without losing it. Once its type is known (its library installed), loading the
// patch again brings the real module back in its place. Placeholders make no sound: the audio engine
// never sees them.
import type { Cable, ModuleDef, ModuleState, Patch, PortDef } from './types';

/** What a placeholder keeps of the module it stands for. */
export interface MissingModule {
  /** The module's type, as it was saved. */
  type: string;
  /** Its input and output jacks with cables, so the cables are kept. */
  inputs: string[];
  outputs: string[];
  /** The module as it was saved, to restore it from. */
  module: Record<string, unknown>;
}

/** The most jacks a placeholder keeps on each side. */
const MAX_JACKS = 32;

/** Whether a module is a placeholder. */
export const isPlaceholder = (m: ModuleState): m is ModuleState & { missing: MissingModule } => m.type === 'missing' && !!m.missing;

/** The jacks of module id that the cables use, inputs and outputs. */
function jacksIn(id: string, cables: unknown[]) {
  const ins = new Set<string>(), outs = new Set<string>();
  for (const c of cables as Partial<Cable>[]) {
    if (c?.to?.m === id && typeof c.to.p === 'string') ins.add(c.to.p);
    if (c?.from?.m === id && typeof c.from.p === 'string') outs.add(c.from.p);
  }
  return { inputs: [...ins].slice(0, MAX_JACKS), outputs: [...outs].slice(0, MAX_JACKS) };
}

/**
 * A placeholder for a saved module of a type that is not known. raw is the module as saved (with
 * string id and type); cables are the saved patch's cables, from which it learns the jacks to keep.
 * A placeholder saved earlier keeps the jacks it had, plus any the cables use.
 */
export function placeholderFor(raw: Record<string, unknown> & { id: string; type: string }, cables: unknown[]): ModuleState {
  const prev = raw.type === 'missing' ? (raw.missing as Partial<MissingModule> | undefined) : undefined;
  const module = prev?.module && typeof prev.module === 'object' ? prev.module : raw;
  const type = typeof prev?.type === 'string' ? prev.type : raw.type;
  const used = jacksIn(raw.id, cables);
  const keep = (a: unknown, b: string[]) => [...new Set([...(Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string') : []), ...b])].slice(0, MAX_JACKS);
  return {
    id: raw.id, type: 'missing', params: {},
    missing: { type: type.slice(0, 80), inputs: keep(prev?.inputs, used.inputs), outputs: keep(prev?.outputs, used.outputs), module: { ...module, id: raw.id } },
  };
}

/** The saved module a placeholder stands for, when its type is known again; null otherwise. */
export function restorable(m: Record<string, unknown>, known: (type: string) => boolean): Record<string, unknown> | null {
  const missing = m.type === 'missing' ? (m.missing as Partial<MissingModule> | undefined) : undefined;
  if (!missing?.module || typeof missing.type !== 'string' || !known(missing.type)) return null;
  return { ...missing.module, id: m.id };
}

/** A short panel name for a type: "lib:drums/tom" → "TOM". */
export const shortName = (type: string) => (type.split(/[/:]/).pop() || type).toUpperCase().slice(0, 12);

const defs = new WeakMap<MissingModule, ModuleDef>();

/** A placeholder's definition: its jacks as the cables used them, and no knobs. base is the MISSING type's own. */
export function placeholderDef(m: ModuleState & { missing: MissingModule }, base: ModuleDef): ModuleDef {
  let d = defs.get(m.missing);
  if (!d) {
    const jack = (id: string): PortDef => ({ id, label: id, kind: 'audio' });
    d = { ...base, name: shortName(m.missing.type), inputs: m.missing.inputs.map(jack), outputs: m.missing.outputs.map(jack) };
    defs.set(m.missing, d);
  }
  return d;
}

/** The patch without placeholders and their cables, as the audio engine plays it. Returns p itself when it holds none. */
export function withoutPlaceholders(p: Patch): Patch {
  if (!p.modules.some(m => m.type === 'missing')) return p;
  const gone = new Set(p.modules.filter(m => m.type === 'missing').map(m => m.id));
  return { modules: p.modules.filter(m => !gone.has(m.id)), cables: p.cables.filter(c => !gone.has(c.from.m) && !gone.has(c.to.m)) };
}
