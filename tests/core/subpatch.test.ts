// Sub-patches: wrapping modules (Ctrl+G), unwrapping them (Ctrl+Shift+G), editing their jacks and
// knobs, flattening them for the audio engine, and checking them when loaded.
import { describe, expect, it } from 'vitest';
import { sanitize } from '../../src/core/patch';
import {
  defOf, editSub, flatJack, flatten, isSub, jackChoices, knobChoices, makeSub, MAX_NAME, pruneSub, sanitizeSub, ungroup,
} from '../../src/core/subpatch';
import type { ModuleState, Patch } from '../../src/core/types';
import { wrap } from '../../src/presetKit';
import { ids, voicePatch, wires } from '../fixtures';

/** The sub-patch module with the given id; fails the test if it is not one. */
function subOf(p: Patch, id: string) {
  const m = p.modules.find(x => x.id === id);
  if (!m || !isSub(m)) throw new Error(`${id} is not a sub-patch`);
  return m;
}

/** Ids handed out by ungroup for clashing modules: deterministic, so tests can name them. */
const counter = () => { let n = 0; return (type: string) => `${type}-new${++n}`; };

/** The voice patch with VCF, ADSR and VCA wrapped into sub-patch "amp", as Ctrl+G does. */
const wrapped = () => makeSub(voicePatch(), ['vcf', 'env', 'vca'], 'AMP', 'amp');

describe('makeSub', () => {
  it('replaces the modules with one sub-patch where the first of them stood', () => {
    expect(ids(wrapped())).toEqual(['keys', 'vco', 'amp', 'out']);
  });

  it('moves the cables between the wrapped modules inside', () => {
    expect(wires(subOf(wrapped(), 'amp').sub.patch)).toEqual(
      ['env.env>vca.cv', 'env.env>vcf.cutoff', 'vcf.lpf>vca.in'].sort());
  });

  it('makes one input jack per outside source and one output jack per inner output used outside', () => {
    const s = subOf(wrapped(), 'amp').sub;
    expect(s.ins.map(x => [x.id, x.label, x.ends])).toEqual([
      ['i1', 'Gate', [{ m: 'env', p: 'gate' }]],
      ['i2', 'In', [{ m: 'vcf', p: 'in' }]],
    ]);
    expect(s.outs.map(x => [x.id, x.label])).toEqual([['o1', 'Out']]);
  });

  it('moves outside cables onto the new jacks, and merges two cables from one output into one', () => {
    expect(wires(wrapped())).toEqual(
      ['keys.voct>vco.voct', 'keys.gate>amp.i1', 'vco.saw>amp.i2', 'amp.o1>out.l', 'amp.o1>out.r'].sort());
  });

  it('feeds every inner jack that one outside source fed from a single input', () => {
    const p = makeSub(voicePatch(), ['env', 'vco'], 'X', 'x');
    const s = subOf(p, 'x').sub;
    // keys.voct and keys.gate are two sources; env.env leaves to two inner jacks outside, but is one output
    expect(s.ins.map(x => x.label)).toEqual(['V/Oct', 'Gate']);
    expect(s.outs.map(x => x.label)).toEqual(['Saw', 'Env']);
    expect(wires(p).filter(w => w.startsWith('x.'))).toEqual(['x.o1>vcf.in', 'x.o2>vca.cv', 'x.o2>vcf.cutoff'].sort());
  });

  it('adds the module name to default labels only where two would read the same', () => {
    // VCA Out and FOLD Out would both read "Out"; the AUDIO inputs they feed are outside
    const twoOuts = makeSub(twoOutsPatch(), ['a', 'b'], 'Z', 'z');
    expect(subOf(twoOuts, 'z').sub.outs.map(x => x.label)).toEqual(['VCA Out', 'FOLD Out']);
    expect(subOf(wrapped(), 'amp').sub.ins.map(x => x.label)).toEqual(['Gate', 'In']);
  });

  it('cuts the name to the longest a panel shows', () => {
    const p = makeSub(voicePatch(), ['vcf'], 'A VERY LONG SUB-PATCH NAME', 's');
    expect(subOf(p, 's').sub.name).toHaveLength(MAX_NAME);
  });

  it('leaves the original patch untouched', () => {
    const p = voicePatch(), before = JSON.stringify(p);
    makeSub(p, ['vcf', 'env'], 'X', 'x');
    expect(JSON.stringify(p)).toBe(before);
  });
});

/** A VCA and a FOLD whose "Out" outputs both leave the group, so their default labels clash. */
function twoOutsPatch(): Patch {
  return sanitize({
    modules: [{ id: 'a', type: 'vca', params: {} }, { id: 'b', type: 'fold', params: {} }, { id: 'out', type: 'audio', params: {} }],
    cables: [{ id: 'c1', from: { m: 'a', p: 'out' }, to: { m: 'out', p: 'l' }, color: '' },
      { id: 'c2', from: { m: 'b', p: 'out' }, to: { m: 'out', p: 'r' }, color: '' }],
  })!;
}

describe('flatten', () => {
  it('returns the patch itself when it holds no sub-patch', () => {
    const p = voicePatch();
    expect(flatten(p)).toBe(p);
  });

  it('sounds the same as the patch before wrapping: the same modules and cables, inner ids prefixed', () => {
    const f = flatten(wrapped());
    const unprefix = (s: string) => s.replace(/amp\//g, '');
    expect(f.modules.map(m => unprefix(m.id)).sort()).toEqual(ids(voicePatch()).sort());
    expect(wires(f).map(unprefix).sort()).toEqual(wires(voicePatch()));
    expect(f.modules.some(m => m.id === 'amp/vcf')).toBe(true);
  });

  it('expands nested sub-patches with every level in the id', () => {
    const inner = makeSub(voicePatch(), ['vcf', 'env', 'vca'], 'AMP', 'amp');
    const outer = makeSub(inner, ['vco', 'amp'], 'VOICE', 'voice');
    const f = flatten(outer);
    expect(f.modules.map(m => m.id).sort()).toEqual(['keys', 'out', 'voice/amp/env', 'voice/amp/vca', 'voice/amp/vcf', 'voice/vco'].sort());
    expect(f.cables).toHaveLength(voicePatch().cables.length);
  });

  it('plays a knob shown on the sub-patch into the inner module', () => {
    const p = wrapped();
    const s = subOf(p, 'amp');
    const knobbed = editSub(p, 'amp', { name: 'AMP', ins: s.sub.ins, outs: s.sub.outs, knobs: [{ id: 'k1', label: 'Cutoff', m: 'vcf', p: 'cutoff' }] });
    const turned: Patch = { ...knobbed, modules: knobbed.modules.map(m => (m.id === 'amp' ? { ...m, params: { k1: 3000 } } : m)) };
    expect(flatten(turned).modules.find(m => m.id === 'amp/vcf')!.params.cutoff).toBe(3000);
  });

  it('bypasses every module inside a bypassed sub-patch', () => {
    const p = wrapped();
    const off: Patch = { ...p, modules: p.modules.map(m => (m.id === 'amp' ? { ...m, bypass: true } : m)) };
    const inside = flatten(off).modules.filter(m => m.id.startsWith('amp/'));
    expect(inside.length).toBe(3);
    expect(inside.every(m => m.bypass)).toBe(true);
  });
});

describe('flatJack', () => {
  it('leads a sub-patch input to the first inner jack it feeds, and an output to its inner output', () => {
    const p = wrapped();
    expect(flatJack(p, 'amp', 'i2', false)).toEqual({ m: 'amp/vcf', p: 'in' });
    expect(flatJack(p, 'amp', 'o1', true)).toEqual({ m: 'amp/vca', p: 'out' });
  });

  it('leads other jacks to themselves, and unknown sub-patch jacks nowhere', () => {
    const p = wrapped();
    expect(flatJack(p, 'vco', 'saw', true)).toEqual({ m: 'vco', p: 'saw' });
    expect(flatJack(p, 'amp', 'o9', true)).toBeNull();
  });
});

describe('ungroup', () => {
  it('undoes makeSub exactly: modules back in place and every cable restored', () => {
    const { patch, ids: back } = ungroup(wrapped(), 'amp', counter());
    expect(ids(patch)).toEqual(['keys', 'vco', 'vcf', 'env', 'vca', 'out']);
    expect(back).toEqual(['vcf', 'env', 'vca']);
    expect(wires(patch)).toEqual(wires(voicePatch()));
  });

  it('writes the sub-patch knob values into the inner modules', () => {
    const p = wrap(voicePatch(), ['vcf', 'env', 'vca'], 'amp', 'AMP', [['vcf', 'cutoff', 'Cutoff']]);
    const turned: Patch = { ...p, modules: p.modules.map(m => (m.id === 'amp' ? { ...m, params: { k1: 5000 } } : m)) };
    const { patch } = ungroup(turned, 'amp', counter());
    expect(patch.modules.find(m => m.id === 'vcf')!.params.cutoff).toBe(5000);
  });

  it('renames inner modules whose ids are taken in the rack', () => {
    const p = wrapped();
    const clash: Patch = { ...p, modules: [...p.modules, { id: 'vcf', type: 'vcf', params: {} } as ModuleState] };
    const { ids: back } = ungroup(clash, 'amp', counter());
    expect(back).toEqual(['vcf-new1', 'env', 'vca']);
  });

  it('leaves the patch alone for a module that is not a sub-patch', () => {
    const p = voicePatch();
    expect(ungroup(p, 'vco', counter())).toEqual({ patch: p, ids: [] });
  });
});

describe('editSub', () => {
  it('renames, relabels jacks and shows knobs starting from the inner values, so nothing jumps', () => {
    const p = wrapped(), s = subOf(p, 'amp').sub;
    const e = editSub(p, 'amp', {
      name: '  FILTER  ', ins: s.ins.map(x => ({ ...x, label: x.label + '!' })), outs: s.outs,
      knobs: [{ id: 'k1', label: 'Cut', m: 'vcf', p: 'cutoff' }],
    });
    const m = subOf(e, 'amp');
    expect(m.sub.name).toBe('FILTER');
    expect(m.sub.ins.map(x => x.label)).toEqual(['Gate!', 'In!']);
    expect(m.params).toEqual({ k1: 800 });
    expect(defOf(m).params.map(x => x.label)).toEqual(['Cut']);
  });

  it('keeps the old name when the new one is blank', () => {
    const p = wrapped(), s = subOf(p, 'amp').sub;
    expect(subOf(editSub(p, 'amp', { ...s, name: '   ' }), 'amp').sub.name).toBe('AMP');
  });

  it('leaves a hidden knob\'s value in the inner module', () => {
    const p = wrap(voicePatch(), ['vcf', 'env', 'vca'], 'amp', 'AMP', [['vcf', 'cutoff', 'Cutoff']]);
    const turned: Patch = { ...p, modules: p.modules.map(m => (m.id === 'amp' ? { ...m, params: { k1: 4321 } } : m)) };
    const s = subOf(turned, 'amp').sub;
    const hidden = editSub(turned, 'amp', { ...s, knobs: [] });
    expect(subOf(hidden, 'amp').sub.patch.modules.find(m => m.id === 'vcf')!.params.cutoff).toBe(4321);
  });

  it('unplugs the outside cables of a jack that is removed', () => {
    const p = wrapped(), s = subOf(p, 'amp').sub;
    const e = editSub(p, 'amp', { ...s, outs: [] });
    expect(wires(e).some(w => w.startsWith('amp.o1'))).toBe(false);
  });
});

describe('pruneSub', () => {
  it('drops jacks and knobs whose inner module is gone, with the cables plugged into them', () => {
    const p = wrap(voicePatch(), ['vcf', 'env', 'vca'], 'amp', 'AMP', [['vcf', 'cutoff', 'Cutoff'], ['env', 'd', 'Decay']]);
    const m = subOf(p, 'amp');
    const noEnv: Patch = {
      ...p,
      modules: p.modules.map(x => (x === m ? { ...m, sub: { ...m.sub, patch: { ...m.sub.patch, modules: m.sub.patch.modules.filter(im => im.id !== 'env') } } } : x)),
    };
    const pruned = pruneSub(noEnv, 'amp');
    const s = subOf(pruned, 'amp');
    expect(s.sub.ins.map(x => x.label)).toEqual(['In']);
    expect(s.sub.knobs.map(k => k.label)).toEqual(['Cutoff']);
    expect(Object.keys(s.params)).toEqual(['k1']);
    expect(wires(pruned)).not.toContain('keys.gate>amp.i1');
  });

  it('returns the patch itself when everything still checks out', () => {
    const p = wrapped();
    expect(pruneSub(p, 'amp')).toBe(p);
  });
});

describe('knobChoices and jackChoices', () => {
  it('offers every knob and jack of every module inside', () => {
    const s = subOf(wrapped(), 'amp').sub;
    const knobs = knobChoices(s);
    expect(knobs[0]).toMatchObject({ id: 'k1', m: 'vcf', p: 'cutoff', module: 'VCF' });
    expect(knobs.some(k => k.m === 'vca' && k.p === 'level')).toBe(true);
    expect(jackChoices(s, true).map(j => `${j.e.m}.${j.e.p}`)).toEqual(['vcf.lpf', 'vcf.hpf', 'env.env', 'vca.out']);
  });
});

describe('sanitizeSub (loading a sub-patch from a file or storage)', () => {
  it('round-trips a valid sub-patch unchanged through JSON', () => {
    const p = wrap(voicePatch(), ['vcf', 'env', 'vca'], 'amp', 'AMP', [['vcf', 'cutoff', 'Cutoff']]);
    const back = sanitize(JSON.parse(JSON.stringify(p)));
    expect(back).toEqual(p);
  });

  it('drops jacks and knobs that point at nothing inside', () => {
    const s = subOf(wrapped(), 'amp').sub;
    const bad = {
      ...s,
      ins: [...s.ins, { id: 'i9', label: 'Ghost', ends: [{ m: 'nope', p: 'in' }] }],
      knobs: [{ id: 'k1', label: 'Ghost', m: 'vcf', p: 'nope' }, { id: 'k2', label: 'Res', m: 'vcf', p: 'res' }],
    };
    const ok = sanitizeSub(bad, sanitize)!;
    expect(ok.ins.map(x => x.id)).toEqual(['i1', 'i2']);
    expect(ok.knobs.map(k => k.id)).toEqual(['k2']);
  });

  it('rejects data that is not a sub-patch, and drops sub modules without one when loading', () => {
    expect(sanitizeSub(null, sanitize)).toBeUndefined();
    expect(sanitizeSub({ name: 'X', patch: 'nope' }, sanitize)).toBeUndefined();
    const p = sanitize({ modules: [{ id: 's', type: 'sub', params: {} }], cables: [] })!;
    expect(p.modules).toEqual([]);
  });

  it('allows an empty sub-patch', () => {
    expect(sanitizeSub({ name: 'EMPTY', patch: { modules: [], cables: [] } }, sanitize)?.patch.modules).toEqual([]);
  });
});
