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
  it.each(builtins)('%s is registered under its own type, in a family', t => {
    expect(getSpec(t).def.type).toBe(t);
    expect(MODULE_GROUPS.some(g => g.types.includes(t)), 'listed in MODULE_GROUPS (core/moduleGroups.ts)').toBe(true);
  });

  it('lists in the families only modules that exist', () => {
    for (const t of MODULE_GROUPS.flatMap(g => g.types)) expect(builtins, t).toContain(t);
  });

  it.each(builtins)('%s documents its purpose, every knob and every jack', t => {
    const { def, doc } = getSpec(t);
    expect(doc.purpose.trim().length).toBeGreaterThan(0);
    expect(doc.about.trim().length).toBeGreaterThan(0);
    for (const p of def.params) expect(doc.params[p.id] ?? doc.extra?.[p.id], `knob ${p.id}`).toBeTruthy();
    for (const p of def.inputs) expect(doc.inputs[p.id], `input ${p.id}`).toBeTruthy();
    for (const p of def.outputs) expect(doc.outputs[p.id], `output ${p.id}`).toBeTruthy();
  });

  it('shows every module in at least one example instrument', () => {
    const used = new Set(PRESETS.flatMap(p => flatten(p.patch).modules.map(m => m.type)));
    expect(builtins.filter(t => !used.has(t))).toEqual([]);
  });
});
