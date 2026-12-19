// Every preset must load cleanly and make sound: no broken cables, and no module left doing nothing.
import { describe, expect, it } from 'vitest';
import { sanitize } from '../src/core/patch';
import { defOf, flatten } from '../src/core/subpatch';
import { levels } from '../src/core/subPath';
import type { Patch } from '../src/core/types';
import { CATEGORIES, isPresetName, PRESETS } from '../src/presets';

/** The modules from which a chain of cables leads into one of the given modules. */
function feeding(p: Patch, into: Set<string>): Set<string> {
  const reach = new Set(into);
  for (let grew = true; grew;) {
    grew = false;
    for (const c of p.cables) if (reach.has(c.to.m) && !reach.has(c.from.m)) { reach.add(c.from.m); grew = true; }
  }
  return reach;
}

describe('presets', () => {
  it('have unique names and known categories', () => {
    const names = PRESETS.map(p => p.name);
    expect(new Set(names).size).toBe(names.length);
    for (const p of PRESETS) expect(CATEGORIES, p.name).toContain(p.category);
  });

  it.each(PRESETS.map(p => [p.name, p] as const))('%s loads unchanged', (_, preset) => {
    expect(sanitize(JSON.parse(JSON.stringify(preset.patch)))).toEqual(preset.patch);
  });

  it.each(PRESETS.map(p => [p.name, p] as const))('%s uses every module: each one is cabled and reaches AUDIO', (_, preset) => {
    // Checked as the engine plays it, so modules inside sub-patches count too
    const p = flatten(preset.patch);
    const audio = new Set(p.modules.filter(m => m.type === 'audio').map(m => m.id));
    expect(audio.size).toBeGreaterThan(0);
    const heard = feeding(p, audio);
    // SCOPE only shows, and modules without jacks (SCENES) work on knobs, not signals
    const jackless = (id: string) => { const d = defOf(p.modules.find(m => m.id === id)!); return !d.inputs.length && !d.outputs.length; };
    const idle = p.modules.filter(m => m.type !== 'scope' && !jackless(m.id) && !heard.has(m.id)).map(m => `${m.id} (${m.type})`);
    expect(idle).toEqual([]);
  });

  it.each(PRESETS.map(p => [p.name, p] as const))('%s stores scenes only of knobs that exist beside its SCENES', (_, preset) => {
    for (const { patch } of levels(preset.patch)) {
      for (const sc of patch.modules.filter(m => m.scenes)) {
        for (const scene of sc.scenes!) {
          for (const [id, knobs] of Object.entries(scene ?? {})) {
            const m = patch.modules.find(x => x.id === id);
            expect(m, `${sc.id} stores missing module ${id}`).toBeDefined();
            const ids = defOf(m!).params.map(pd => pd.id);
            for (const k of Object.keys(knobs)) expect(ids, `${id}.${k}`).toContain(k);
          }
        }
      }
    }
  });

  it.each(PRESETS.map(p => [p.name, p] as const))('%s has a description', (_, preset) => {
    expect(preset.desc.length).toBeGreaterThan(40);
  });
});

describe('built-in instrument names', () => {
  it('are recognised whatever their case or spacing, and others are not', () => {
    expect(isPresetName('Basic voice')).toBe(true);
    expect(isPresetName('  basic VOICE ')).toBe(true);
    expect(isPresetName('Basic voice 2')).toBe(false);
    expect(PRESETS.every(p => isPresetName(p.name))).toBe(true);
  });
});
