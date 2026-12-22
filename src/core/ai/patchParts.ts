// Finding a module and a knob that the assistant names, and checking the value it gives: shared by the operations on instruments and those
// on lines. What is not there is said back with what is, so that Claude can correct it.
import { defOf } from '../subpatch';
import type { ModuleState, ParamDef, Patch } from '../types';
import { moduleLabel } from './songReader';
import { ToolInputError } from './toolInput';

/** A module in a patch by id, or an error listing the modules. */
export function moduleIn(p: Patch, id: string): ModuleState {
  const m = p.modules.find(x => x.id === id);
  if (!m) throw new ToolInputError(`There is no module “${id}” here. The modules: ${p.modules.map(x => `${moduleLabel(x)} (${x.id})`).join(', ') || 'none'}.`);
  return m;
}

/** A knob of a module by id or label (case ignored), or an error listing its knobs. */
export function knobIn(m: ModuleState, knob: string): ParamDef {
  const params = defOf(m).params, k = knob.trim().toLowerCase();
  const p = params.find(x => x.id.toLowerCase() === k) ?? params.find(x => x.label.toLowerCase() === k);
  if (!p) throw new ToolInputError(`${moduleLabel(m)} (${m.id}) has no knob “${knob}”. Its knobs: ${params.map(x => `${x.label || x.id} (${x.min} to ${x.max})`).join(', ') || 'none'}.`);
  return p;
}

/** A value for a knob, in its own range and on its steps. */
export function knobValue(m: ModuleState, p: ParamDef, v: unknown): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < p.min || v > p.max) {
    throw new ToolInputError(`${p.label || p.id} of ${moduleLabel(m)} takes a number from ${p.min} to ${p.max}, the number in brackets in read_instrument.`);
  }
  return p.step ? Math.round(v / p.step) * p.step : v;
}
