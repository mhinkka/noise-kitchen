// What Module properties tell of a module, and finding the modules that a chip in Instrument properties stands for.
import { describe, expect, it } from 'vitest';
import { modulesAt, moduleSummary } from '../../src/core/instrumentInfo';
import { controlsOf, jacksOf, moduleFacts, samplesPlayed } from '../../src/core/moduleFacts';
import { EMPTY_MULTI } from '../../src/core/multi';
import { makeModule } from '../../src/core/patch';
import { makeSub } from '../../src/core/subpatch';
import type { Patch } from '../../src/core/types';
import { moduleOrder } from '../../src/modules';

const patch: Patch = {
  modules: [makeModule('vco', 'a'), makeModule('vco', 'b'), makeModule('vcf', 'f', { cutoff: 500 }), makeModule('audio', 'o')],
  cables: [{ id: '1', color: '#fff', from: { m: 'a', p: 'saw' }, to: { m: 'f', p: 'in' } }, { id: '2', color: '#fff', from: { m: 'f', p: 'lpf' }, to: { m: 'o', p: 'l' } }],
};

describe('the properties of a module', () => {
  it('list every knob and jack of every type, with what each is for', () => {
    for (const t of moduleOrder().filter(x => x !== 'missing' && x !== 'sub')) {
      const m = makeModule(t, 'm');
      for (const c of controlsOf(m)) expect([t, c.id, !!c.value, c.normal]).toEqual([t, c.id, true, undefined]);
      for (const j of [...jacksOf(m, false), ...jacksOf(m, true)]) expect([t, j.id, !!j.about, j.to]).toEqual([t, j.id, true, []]);
    }
  });

  it('tell where a knob was moved, and what is at the other ends of its cables', () => {
    const f = patch.modules[2], moved = controlsOf(f).filter(c => c.normal !== undefined);
    expect(moved.map(c => c.label)).toEqual(['Cutoff']);
    expect(jacksOf(f, false, patch).filter(j => j.to.length).map(j => [j.label, j.to.map(e => [e.module.id, e.name, e.jack])])).toEqual([['In', [['a', 'VCO', 'Saw']]]]);
    expect(jacksOf(f, true, patch).flatMap(j => j.to.map(e => e.name + ' ' + e.jack))).toEqual(['AUDIO L']);
    expect(controlsOf({ ...f, midi: { cutoff: { cc: 74, ch: 1 } } }).find(c => c.id === 'cutoff')!.moved).toEqual(['MIDI controller 74, channel 1']);
    expect(moduleFacts({ ...f, bypass: true }, () => undefined).map(([k]) => k)).toContain('Bypassed');
  });

  it('list the samples of a MULTI once each, with their keys', () => {
    const z = { sample: 's', low: 36, high: 47, root: 40, cents: 0, gain: 1, pan: 0 };
    expect(samplesPlayed({ ...makeModule('multi', 'm'), multi: { ...EMPTY_MULTI, zones: [z, { ...z, low: 48, high: 60, root: 52 }] } })).toEqual([{ id: 's', where: 'C2 to B2, own note E2; C3 to C4, own note E3' }]);
    expect(samplesPlayed(makeModule('vco', 'v'))).toEqual([]);
  });

  it('are found for a chip: all of one kind, and those inside a sub-patch', () => {
    const [vco] = moduleSummary(patch);
    expect(modulesAt(patch, [vco])!.modules.map(m => m.id)).toEqual(['a', 'b']);
    const sub = makeSub(patch, ['a', 'f'], 'BAND', 's'), use = moduleSummary(sub).find(u => u.sub !== undefined)!;
    expect(modulesAt(sub, [use])!.modules.map(m => m.id)).toEqual(['s']);
    expect(modulesAt(sub, [use, use.inner!.find(u => u.name === 'VCF')!])!.modules[0].type).toBe('vcf');
    expect(modulesAt(patch, [use])).toBeUndefined();
  });
});
