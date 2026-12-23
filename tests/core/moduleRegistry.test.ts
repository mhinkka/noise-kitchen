// Every built-in module is registered completely: listed in a family, keyed by its own type, fully
// documented, and shown in at least one example instrument. A step left out of the recipe in
// docs/recipes.md ("Add a module") fails here.
import { describe, expect, it } from 'vitest';
import { MODULE_GROUPS } from '../../src/core/moduleGroups';
import { flatten } from '../../src/core/subpatch';
import { getSpec, moduleOrder } from '../../src/modules';
import { PRESETS } from '../../src/presets';

const builtins = moduleOrder().filter(t => !t.startsWith('lib:'));

describe('module registry', () => {
  it('has every module under its own type, in a family', () => {
    for (const t of builtins) {
      expect(getSpec(t).def.type).toBe(t);
      expect(MODULE_GROUPS.some(g => g.types.includes(t)), `${t} is listed in MODULE_GROUPS (core/moduleGroups.ts)`).toBe(true);
    }
  });

  it('lists in the families only modules that exist', () => {
    for (const t of MODULE_GROUPS.flatMap(g => g.types)) expect(builtins, t).toContain(t);
  });

  it('documents the purpose, every knob and every jack of every module', () => {
    const missing = builtins.flatMap(t => {
      const { def, doc } = getSpec(t);
      return [...(doc.purpose.trim() ? [] : ['purpose']), ...(doc.about.trim() ? [] : ['about']),
        ...def.params.filter(p => !(doc.params[p.id] ?? doc.extra?.[p.id])).map(p => `knob ${p.id}`),
        ...def.inputs.filter(p => !doc.inputs[p.id]).map(p => `input ${p.id}`), ...def.outputs.filter(p => !doc.outputs[p.id]).map(p => `output ${p.id}`)].map(x => `${t}: ${x}`);
    });
    expect(missing).toEqual([]);
  });

  it('shows every module in at least one example instrument', () => {
    const used = new Set(PRESETS.flatMap(p => flatten(p.patch).modules.map(m => m.type)));
    expect(builtins.filter(t => !used.has(t))).toEqual([]);
  });
});
