// The module registry and placeholders: modules added while the app runs, and modules of unknown
// types kept, with their settings and cables, until their type is known again.
import { afterEach, describe, expect, it } from 'vitest';
import { enginePatch } from '../../src/core/bypass';
import { groupOf, CUSTOM_GROUP } from '../../src/core/moduleGroups';
import { searchModules } from '../../src/core/moduleSearch';
import { sanitize } from '../../src/core/patch';
import { isPlaceholder } from '../../src/core/placeholder';
import { defOf, makeSub } from '../../src/core/subpatch';
import type { CustomType, ModuleSpec, Patch } from '../../src/core/types';
import { getSpec, isKnownType, moduleOrder, registerModule, unregisterModule } from '../../src/modules';
import vca from '../../src/modules/vca';
import { voicePatch, wires } from '../fixtures';

const CRUSH: CustomType = 'lib:test/crush';
/** A registered test module: a VCA under another name, so it has real audio and jacks. */
const crushSpec = (family?: string): ModuleSpec => ({
  ...vca, def: { ...vca.def, type: CRUSH, name: 'CRUSH', full: 'Test bit crusher', family },
  doc: { ...vca.doc, purpose: 'Crushes bits for the tests.' },
});

afterEach(() => unregisterModule(CRUSH));

/** The voice patch with its VCF swapped for a CRUSH module with the same cables, as saved by an app that had it. */
function savedWithCrush(): Patch {
  const p = voicePatch();
  return JSON.parse(JSON.stringify({
    modules: p.modules.map(m => (m.id === 'vcf' ? { id: 'vcf', type: CRUSH, params: { level: 1.5 } } : m)),
    cables: p.cables.map(c => ({ ...c, from: c.from.m === 'vcf' ? { m: 'vcf', p: 'out' } : c.from, to: c.to.m === 'vcf' ? { m: 'vcf', p: c.to.p === 'in' ? 'in' : 'cv' } : c.to })),
  }));
}

describe('the module registry', () => {
  it('adds and removes module types while the app runs', () => {
    expect(isKnownType(CRUSH)).toBe(false);
    registerModule(crushSpec());
    expect(isKnownType(CRUSH)).toBe(true);
    expect(getSpec(CRUSH).def.name).toBe('CRUSH');
    expect(moduleOrder()[moduleOrder().length - 1]).toBe(CRUSH);
    unregisterModule(CRUSH);
    expect(isKnownType(CRUSH)).toBe(false);
    expect(getSpec(CRUSH).def.type).toBe('missing'); // a type just taken away draws as a placeholder
  });

  it('only takes types starting with "lib:", so built-in modules cannot be replaced', () => {
    expect(() => registerModule({ ...vca, def: { ...vca.def, type: 'vcf' } })).toThrow();
  });

  it('puts registered modules in the family they name, or under Custom', () => {
    registerModule(crushSpec('fx'));
    expect(groupOf(CRUSH).id).toBe('fx');
    registerModule(crushSpec());
    expect(groupOf(CRUSH)).toBe(CUSTOM_GROUP);
  });

  it('makes registered modules searchable, and forgets them when removed', () => {
    registerModule(crushSpec());
    expect(searchModules('crush')).toContain(CRUSH);
    unregisterModule(CRUSH);
    expect(searchModules('crush')).not.toContain(CRUSH);
  });

  it('never lists sub-patches and placeholders as modules to add', () => {
    expect(moduleOrder()).not.toContain('sub');
    expect(moduleOrder()).not.toContain('missing');
  });
});

describe('placeholders', () => {
  it('keep a module of an unknown type, with its settings and every cable', () => {
    const saved = savedWithCrush();
    const p = sanitize(saved)!;
    const m = p.modules.find(x => x.id === 'vcf')!;
    expect(isPlaceholder(m)).toBe(true);
    expect(m.missing!.type).toBe(CRUSH);
    expect(m.missing!.module.params).toEqual({ level: 1.5 });
    expect(defOf(m).name).toBe('CRUSH');
    expect(defOf(m).inputs.map(x => x.id).sort()).toEqual(['cv', 'in']);
    expect(wires(p)).toEqual(wires(saved));
  });

  it('survive saving and loading again unchanged', () => {
    const p = sanitize(savedWithCrush())!;
    expect(sanitize(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it('turn back into the real module once its type is registered', () => {
    const p = sanitize(savedWithCrush())!;
    registerModule(crushSpec());
    const back = sanitize(JSON.parse(JSON.stringify(p)))!;
    const m = back.modules.find(x => x.id === 'vcf')!;
    expect(m.type).toBe(CRUSH);
    expect(m.params.level).toBe(1.5);
    expect(wires(back)).toEqual(wires(savedWithCrush()));
  });

  it('are left out of the sound, with their cables', () => {
    const p = sanitize(savedWithCrush())!;
    const e = enginePatch(p);
    expect(e.modules.some(m => m.id === 'vcf')).toBe(false);
    expect(e.cables.some(c => c.from.m === 'vcf' || c.to.m === 'vcf')).toBe(false);
    expect(e.modules.length).toBe(p.modules.length - 1);
  });

  it('work inside sub-patches too', () => {
    const p = sanitize(savedWithCrush())!;
    const wrapped = sanitize(JSON.parse(JSON.stringify(makeSub(p, ['vcf', 'env'], 'S', 's'))))!;
    const inner = wrapped.modules.find(m => m.id === 's')!.sub!.patch.modules.find(m => m.id === 'vcf')!;
    expect(isPlaceholder(inner)).toBe(true);
    expect(enginePatch(wrapped).modules.some(m => m.id === 's/vcf')).toBe(false);
  });
});
