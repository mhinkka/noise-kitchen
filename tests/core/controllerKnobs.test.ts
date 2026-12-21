import { describe, expect, it } from 'vitest';
import { chooseKnob, controllerKnobs, CONTROLLER_KNOBS } from '../../src/core/controllerKnobs';
import { compactPatch } from '../../src/core/compactPatch';
import { makeModule, sanitize } from '../../src/core/patch';
import { SubPath } from '../../src/core/subPath';
import type { ModType, Patch } from '../../src/core/types';
import { PRESETS } from '../../src/presets';

const rack = (...types: ModType[]): Patch => ({ modules: types.map((t, i) => makeModule(t, `${t}${i}`)), cables: [] });
const names = (p: Patch) => controllerKnobs(p).map(s => s && `${s.module.id}.${s.param.id}`);

describe('the knobs a controller moves', () => {
  it('are the ones that change the sound most, whatever the order of the rack', () => {
    expect(names(rack('adsr', 'delay', 'vcf'))).toEqual(['vcf2.cutoff', 'vcf2.res', 'adsr0.a', 'adsr0.d', 'adsr0.s', 'adsr0.r', 'delay1.mix', 'delay1.fb']);
  });
  it('leave out bypassed modules, and go on to the second of a type', () => {
    const p = rack('vcf', 'vcf');
    expect(names(p)).toEqual(['vcf0.cutoff', 'vcf0.res', 'vcf0.drive', 'vcf1.cutoff', 'vcf1.res', 'vcf1.drive', undefined, undefined]);
    p.modules[0].bypass = true;
    expect(names(p)[0]).toBe('vcf1.cutoff');
  });
  it('give the user’s choice its place, once, and take it from the knob that had it', () => {
    const p = rack('vco', 'vcf'), one = chooseKnob(p, SubPath.ROOT, 'vco0', 'fine', 1);
    expect(names(one).slice(0, 3)).toEqual(['vco0.fine', 'vcf1.cutoff', 'vcf1.res']);
    const two = chooseKnob(one, SubPath.ROOT, 'vcf1', 'cutoff', 1);
    expect(names(two).slice(0, 2)).toEqual(['vcf1.cutoff', 'vcf1.res']);
    expect(two.modules[0].ctl).toBeUndefined();
    expect(names(two).filter(n => n === 'vcf1.cutoff')).toHaveLength(1);
    expect(chooseKnob(two, SubPath.ROOT, 'vcf1', 'cutoff', 0)).toEqual(p);
  });
  it('leave out what MIDI learn has mapped', () => {
    const p = rack('vcf');
    p.modules[0].midi = { cutoff: { cc: 74, ch: 1 } };
    expect(names(p)[0]).toBe('vcf0.res');
  });
  it('keep a choice when saved and shared, but not a broken one', () => {
    const p = chooseKnob(rack('vcf'), SubPath.ROOT, 'vcf0', 'drive', 3);
    expect(sanitize(JSON.parse(JSON.stringify(compactPatch(p))))!.modules[0].ctl).toEqual({ drive: 3 });
    for (const ctl of [{ drive: 0 }, { drive: 9 }, { nothing: 1 }, { drive: '1' }, 5]) {
      expect(sanitize({ ...p, modules: [{ ...p.modules[0], ctl }] })!.modules[0].ctl).toBeUndefined();
    }
  });
  it('are found in nearly every example instrument', () => {
    const few = PRESETS.filter(p => controllerKnobs(p.patch).filter(Boolean).length < 4).map(p => p.name);
    expect(few.length).toBeLessThan(PRESETS.length / 10);
    expect(controllerKnobs(PRESETS[0].patch)).toHaveLength(CONTROLLER_KNOBS);
  });
});
