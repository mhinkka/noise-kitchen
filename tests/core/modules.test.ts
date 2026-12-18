// The module catalogue: every module's definition, its family, and searching for modules.
import { describe, expect, it } from 'vitest';
import { groupOf, groupTypes, MODULE_GROUPS, moduleColor } from '../../src/core/moduleGroups';
import { searchModules } from '../../src/core/moduleSearch';
import { getDef, isBuiltinType, moduleOrder } from '../../src/modules';
import type { ModType } from '../../src/core/types';

const types = [...moduleOrder(), 'sub', 'missing'] as ModType[];

describe('module definitions', () => {
  it.each(types)('%s has unique ports and knobs with defaults in range', type => {
    const d = getDef(type);
    const unique = (xs: { id: string }[]) => new Set(xs.map(x => x.id)).size === xs.length;
    expect(unique(d.params)).toBe(true);
    expect(unique(d.inputs)).toBe(true);
    expect(unique(d.outputs)).toBe(true);
    for (const p of d.params) {
      expect(p.min, p.id).toBeLessThanOrEqual(p.def);
      expect(p.def, p.id).toBeLessThanOrEqual(p.max);
      if (p.exp) expect(p.min, `${p.id} is exponential`).toBeGreaterThan(0);
    }
  });

  it('lists every addable module in the Add module order, and each in a family', () => {
    for (const t of moduleOrder()) expect(isBuiltinType(t)).toBe(true);
    for (const t of types) expect(() => groupOf(t)).not.toThrow();
  });
});

describe('module families', () => {
  it('give back the families in order for the full list', () => {
    const all = MODULE_GROUPS.flatMap(g => g.types);
    expect(groupTypes(all).map(x => x.group)).toEqual(MODULE_GROUPS.filter(g => g.types.length));
  });

  it('colour modules as #rrggbb, telling family members apart', () => {
    for (const t of types) expect(moduleColor(t)).toMatch(/^#[0-9a-f]{6}$/);
    const g = MODULE_GROUPS.find(x => x.types.length > 1)!;
    expect(moduleColor(g.types[0])).not.toBe(moduleColor(g.types[1]));
  });
});

describe('searchModules', () => {
  it('finds modules by name first', () => {
    expect(searchModules('vco')[0]).toBe('vco');
    expect(searchModules('ADSR')[0]).toBe('adsr');
  });

  it('ignores punctuation and spacing in names', () => {
    expect(searchModules('seq3')).toContain('seq3');
  });

  it('finds modules by everyday words', () => {
    expect(searchModules('reverb')).toContain('plate');
    expect(searchModules('echo')).toEqual(expect.arrayContaining(['delay', 'ddl']));
    expect(searchModules('piano')).toContain('keys');
  });

  it('needs every word to match', () => {
    expect(searchModules('echo piano')).toEqual([]);
  });

  it('finds nothing for an empty or meaningless query', () => {
    expect(searchModules('   ')).toEqual([]);
    expect(searchModules('zzzzqqq')).toEqual([]);
  });
});
