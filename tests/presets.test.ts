// Every preset must load cleanly and make sound: no broken cables, and no module left doing nothing.
import { describe, expect, it } from 'vitest';
import { sanitize } from '../src/core/patch';
import { defOf, flatten } from '../src/core/subpatch';
import { levels } from '../src/core/subPath';
import type { Patch } from '../src/core/types';
import { tidyGm } from '../src/core/generalMidi';
import { CATEGORIES, isPresetName, PRESETS, withBuiltinGm } from '../src/presets';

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

  it('have General MIDI programs that exist, each on one of them only', () => {
    const numbers = PRESETS.flatMap(p => p.gm ?? []);
    expect(numbers.map(tidyGm)).toEqual(numbers);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(numbers.length).toBe(129);
  });

  it('follow how hard a note is played when they have a General MIDI program', () => {
    for (const p of PRESETS.filter(x => x.gm && x.gm !== 'drums')) { // KIT does that by itself
      const { cables } = p.patch, has = (from: string, to: string) => cables.some(c => `${c.from.m}.${c.from.p}` === from && c.to.m === to);
      const chords = has('keys.pvel', 'vel');
      expect(chords || has('keys.vel', 'vel'), p.name).toBe(true);
      // Chords take all three thick cables: a mono pitch or gate beside them would play every voice alike
      expect(cables.filter(c => c.from.m === 'keys' && c.to.m !== 'scope').every(c => c.from.p.startsWith('p') === chords), p.name).toBe(true);
    }
  });

  it('give their program to a rack saved under their name before programs were kept, and to no other', () => {
    const p = { modules: [], cables: [] };
    expect(withBuiltinGm({ ...p, name: 'synth violin' }).gm).toBe(41);
    expect(withBuiltinGm({ ...p, name: 'Synth violin', gm: 42 }).gm).toBe(42);
    const mine = { ...p, name: 'My violin' };
    expect(withBuiltinGm(mine)).toBe(mine);
  });

  it('let the song choose their notes where QUANT does, but for those that bring chords or a tune of their own', () => {
    const quants = (p: Patch) => flatten(p).modules.filter(m => m.type === 'quant');
    const alone = PRESETS.filter(p => quants(p.patch).some(m => !m.params.song)).map(p => p.name);
    expect(alone.sort()).toEqual(['Scene melody', 'Sub-patch song', 'Switchyard']);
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
