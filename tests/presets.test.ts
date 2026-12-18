// Every preset must load cleanly and make sound: no broken cables, and no module left doing nothing.
import { describe, expect, it } from 'vitest';
import { sanitize } from '../src/core/patch';
import { flatten } from '../src/core/subpatch';
import type { Patch } from '../src/core/types';
import { CATEGORIES, PRESETS } from '../src/presets';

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
    const idle = p.modules.filter(m => m.type !== 'scope' && !heard.has(m.id)).map(m => `${m.id} (${m.type})`);
    expect(idle).toEqual([]);
  });

  it.each(PRESETS.map(p => [p.name, p] as const))('%s has a description', (_, preset) => {
    expect(preset.desc.length).toBeGreaterThan(40);
  });
});
