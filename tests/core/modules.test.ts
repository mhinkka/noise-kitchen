// The module catalogue: every module's definition, its family, and searching for modules.
import { describe, expect, it } from 'vitest';
import { groupTypes, MODULE_GROUPS, moduleColor } from '../../src/core/moduleGroups';
import { searchModules } from '../../src/core/moduleSearch';
import { getDef, moduleOrder } from '../../src/modules';
import type { ModType } from '../../src/core/types';

const types = [...moduleOrder(), 'sub', 'missing'] as ModType[];

describe('module definitions', () => {
  it('have unique ports and knobs, with defaults in range', () => {
    const unique = (xs: { id: string }[]) => new Set(xs.map(x => x.id)).size === xs.length;
    for (const type of types) {
      const d = getDef(type);
      expect([d.params, d.inputs, d.outputs].map(unique), type).toEqual([true, true, true]);
      for (const p of d.params) {
        expect(p.min, `${type}.${p.id}`).toBeLessThanOrEqual(p.def);
        expect(p.def, `${type}.${p.id}`).toBeLessThanOrEqual(p.max);
        if (p.exp) expect(p.min, `${type}.${p.id} is exponential`).toBeGreaterThan(0);
      }
    }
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
