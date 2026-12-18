// Copy and paste of modules, kept in the browser's storage.
import { beforeEach, describe, expect, it } from 'vitest';
import { makeClip, pasteClip, readClip, writeClip } from '../../src/core/clipboard';
import { ids, voicePatch, wires } from '../fixtures';

/** A minimal in-memory localStorage, as Node has none by default. */
beforeEach(() => {
  const store = new Map<string, string>();
  globalThis.localStorage = {
    getItem: k => store.get(k) ?? null, setItem: (k, v) => void store.set(k, String(v)), removeItem: k => void store.delete(k),
    clear: () => store.clear(), key: i => [...store.keys()][i] ?? null, get length() { return store.size; },
  } as Storage;
});

describe('makeClip', () => {
  it('copies the modules in rack order with the cables between them and into them', () => {
    const c = makeClip(voicePatch(), ['vca', 'vcf']);
    expect(c.modules.map(m => m.id)).toEqual(['vcf', 'vca']);
    expect(c.cables.map(x => `${x.from.m}>${x.to.m}`)).toEqual(['vcf>vca']);
    expect(c.inputs.map(x => `${x.from.m}>${x.to.m}`).sort()).toEqual(['env>vca', 'env>vcf', 'vco>vcf']);
  });
});

describe('pasteClip', () => {
  it('adds copies with new ids after the chosen module, wired among themselves', () => {
    const p = voicePatch();
    const { patch, ids: added } = pasteClip(p, makeClip(p, ['vcf', 'vca']), 'vco', false);
    expect(added).toHaveLength(2);
    expect(ids(patch).slice(2, 4)).toEqual(added);
    expect(added.some(id => ids(p).includes(id))).toBe(false);
    expect(patch.cables.length).toBe(p.cables.length + 1);
  });

  it('with cables, also brings the cables into them from modules still in the patch', () => {
    const p = voicePatch();
    const clip = makeClip(p, ['vcf']);
    const without = pasteClip(p, clip, null, false), withC = pasteClip(p, clip, null, true);
    expect(ids(withC.patch)[withC.patch.modules.length - 1]).toBe(withC.ids[0]); // at the end
    expect(withC.patch.cables.length - without.patch.cables.length).toBe(2); // vco.saw and env.env
    const gone = { ...p, modules: p.modules.filter(m => m.id !== 'env') };
    expect(pasteClip(gone, clip, null, true).patch.cables.length - p.cables.length).toBe(1);
  });

  it('does not copy MIDI mappings, so copies are not played by the originals\' controllers', () => {
    const p = voicePatch();
    p.modules[2] = { ...p.modules[2], midi: { cutoff: { cc: 74, ch: 1 } } };
    const { patch, ids: added } = pasteClip(p, makeClip(p, ['vcf']), null, false);
    expect(patch.modules.find(m => m.id === added[0])!.midi).toBeUndefined();
  });

  it('leaves the original wiring as it was', () => {
    const p = voicePatch();
    const { patch } = pasteClip(p, makeClip(p, ['vcf']), null, true);
    expect(wires(patch)).toEqual(expect.arrayContaining(wires(p)));
  });
});

describe('the stored clipboard', () => {
  it('reads back what was written', () => {
    const c = makeClip(voicePatch(), ['vcf', 'vca']);
    writeClip(c);
    expect(readClip()).toEqual(c);
  });

  it('is empty when nothing or garbage is stored, and drops unknown modules and dangling cables', () => {
    expect(readClip()).toBeNull();
    localStorage.setItem('modsynth.clip.v1', '{not json');
    expect(readClip()).toBeNull();
    const c = makeClip(voicePatch(), ['vcf', 'vca']);
    writeClip({ ...c, modules: [c.modules[0], { id: 'x', type: 'theremin' as never, params: {} }] });
    const back = readClip()!;
    expect(back.modules.map(m => m.id)).toEqual(['vcf']);
    expect(back.cables).toEqual([]); // its only cable went to the VCA, which is not in the clip
  });
});
