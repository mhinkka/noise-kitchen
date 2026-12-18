// The patch format: making modules, fresh ids, the tutorial patch, and checking loaded patches.
import { describe, expect, it } from 'vitest';
import { freshIds, makeModule, sanitize, tutorialPatch } from '../../src/core/patch';
import { getDef } from '../../src/modules';
import { ids, voicePatch, wires } from '../fixtures';

describe('makeModule', () => {
  it('starts every knob at its default, with overrides on top', () => {
    const m = makeModule('vcf', 'f', { res: 0.7 });
    expect(m).toMatchObject({ id: 'f', type: 'vcf' });
    for (const p of getDef('vcf').params) expect(m.params[p.id]).toBe(p.id === 'res' ? 0.7 : p.def);
  });
});

describe('freshIds', () => {
  it('renames every module and cable but keeps the wiring', () => {
    const p = voicePatch(), f = freshIds(p);
    expect(ids(f).some(id => ids(p).includes(id))).toBe(false);
    expect(f.cables.some(c => p.cables.some(o => o.id === c.id))).toBe(false);
    const byType = (q: typeof p) => q.cables.map(c => {
      const t = (id: string) => q.modules.find(m => m.id === id)!.type;
      return `${t(c.from.m)}.${c.from.p}>${t(c.to.m)}.${c.to.p}`;
    }).sort();
    expect(byType(f)).toEqual(byType(p));
  });
});

describe('tutorialPatch', () => {
  it('holds every module of the wired version when unwired, and wires only valid cables', () => {
    const bare = tutorialPatch(false), wired = tutorialPatch(true);
    expect(ids(bare)).toEqual(expect.arrayContaining(ids(wired)));
    expect(bare.cables).toEqual([]);
    expect(wired.cables.length).toBeGreaterThan(0);
    expect(sanitize(wired)!.cables).toHaveLength(wired.cables.length);
  });
});

describe('sanitize', () => {
  it('round-trips a valid patch through JSON', () => {
    const p = voicePatch();
    expect(sanitize(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it('rejects things that are not patches', () => {
    for (const x of [null, undefined, 42, 'patch', {}, { modules: [] }, { modules: {}, cables: [] }]) expect(sanitize(x)).toBeNull();
  });

  it('drops unknown module types and cables to missing modules or ports', () => {
    const p = voicePatch();
    const bad = {
      modules: [...p.modules, { id: 'x', type: 'theremin', params: {} }, { type: 'vco', params: {} }],
      cables: [...p.cables,
        { id: 'b1', from: { m: 'x', p: 'out' }, to: { m: 'out', p: 'l' } },
        { id: 'b2', from: { m: 'vco', p: 'nope' }, to: { m: 'out', p: 'l' } },
        { id: 'b3', from: { m: 'vco', p: 'saw' }, to: { m: 'vco', p: 'saw' } }, // an output is not an input
        null],
    };
    const s = sanitize(bad)!;
    expect(ids(s)).toEqual(ids(p));
    expect(wires(s)).toEqual(wires(p));
  });

  it('fills in missing knobs with defaults and drops values that are not numbers', () => {
    const s = sanitize({ modules: [{ id: 'f', type: 'vcf', params: { res: 0.5, cutoff: 'loud' } }], cables: [] })!;
    expect(s.modules[0].params.res).toBe(0.5);
    expect(s.modules[0].params.cutoff).toBe(getDef('vcf').params.find(p => p.id === 'cutoff')!.def);
  });

  it('keeps bypass and a sample name, cutting over-long names', () => {
    const s = sanitize({ modules: [{ id: 's', type: 'vcf', params: {}, bypass: true, sample: 'x'.repeat(200) }], cables: [] })!;
    expect(s.modules[0].bypass).toBe(true);
    expect(s.modules[0].sample).toHaveLength(80);
  });
});

describe('sanitize: MIDI mappings', () => {
  it('keeps valid mappings to existing knobs and drops the rest', () => {
    const s = sanitize({
      modules: [{
        id: 'f', type: 'vcf', params: {},
        midi: { cutoff: { cc: 74, ch: 1 }, res: { cc: 200, ch: 1 }, drive: { cc: 1, ch: 0 }, nope: { cc: 1, ch: 1 } },
      }], cables: [],
    })!;
    expect(s.modules[0].midi).toEqual({ cutoff: { cc: 74, ch: 1 } });
  });

  it('leaves no mapping object when none is valid', () => {
    const s = sanitize({ modules: [{ id: 'f', type: 'vcf', params: {}, midi: { res: { cc: -1, ch: 1 } } }], cables: [] })!;
    expect(s.modules[0].midi).toBeUndefined();
  });
});
