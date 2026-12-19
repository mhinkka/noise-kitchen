// Module presets: what a preset keeps, checking it on the way back from storage, and loading it.
import { describe, expect, it } from 'vitest';
import { applyPreset, checkPresetState, hasPresets, presetName, presetOf } from '../../src/core/modulePresets';
import type { ModuleState, Patch } from '../../src/core/types';

const vcf: ModuleState = { id: 'f', type: 'vcf', params: { cutoff: 800, res: 0.7 }, midi: { cutoff: { cc: 1, ch: 1 } }, bypass: true };
const patchOf = (...modules: ModuleState[]): Patch => ({ modules, cables: [] });

describe('module presets', () => {
  it('keep the knobs, sample, code and name, but not the place in the rack', () => {
    expect(presetOf(vcf)).toEqual({ params: { cutoff: 800, res: 0.7 } });
    expect(presetOf({ id: 's', type: 'sampler', params: {}, sample: 'smp-1' })).toEqual({ params: {}, sample: 'smp-1' });
    expect(presetOf({ id: 'x', type: 'script', params: {}, code: 'class X {}', name: 'ACID' })).toEqual({ params: {}, code: 'class X {}', name: 'ACID' });
  });

  it('are not offered for sub-patches and placeholders', () => {
    expect(hasPresets(vcf)).toBe(true);
    expect(hasPresets({ type: 'sub' })).toBe(false);
    expect(hasPresets({ type: 'missing' })).toBe(false);
  });

  it('load knobs within their ranges, with defaults for missing ones, keeping MIDI, bypass and id', () => {
    const p = applyPreset(patchOf(vcf), 'f', { params: { cutoff: 1e9, nonsense: 3 } });
    const m = p.modules[0];
    expect(m.id).toBe('f');
    expect(m.midi).toEqual(vcf.midi);
    expect(m.bypass).toBe(true);
    expect(m.params.nonsense).toBeUndefined();
    expect(m.params.cutoff).toBeLessThan(1e9);
    expect(m.params.res).not.toBe(0.7); // not in the preset: back to the default
  });

  it('load only into the module asked for', () => {
    const other = { ...vcf, id: 'g' };
    const p = applyPreset(patchOf(vcf, other), 'f', { params: { cutoff: 500 } });
    expect(p.modules[1]).toBe(other);
  });

  it('replace a SAMPLER’s sample', () => {
    const p = applyPreset(patchOf({ id: 's', type: 'sampler', params: {}, sample: 'a' }), 's', { params: {}, sample: 'b' });
    expect(p.modules[0].sample).toBe('b');
  });

  it('are checked when read back: only finite numbers as knobs', () => {
    expect(checkPresetState(null)).toBeNull();
    expect(checkPresetState({ params: 5 })).toBeNull();
    expect(checkPresetState({ params: { a: 1, b: 'x', c: Infinity }, sample: 7, name: 'N' })).toEqual({ params: { a: 1 }, name: 'N' });
  });

  it('tidy their names', () => {
    expect(presetName('  Fat   bass ')).toBe('Fat bass');
    expect(presetName('x'.repeat(100))).toHaveLength(40);
    expect(presetName('   ')).toBe('');
  });
});
