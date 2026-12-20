import { describe, expect, it } from 'vitest';
import { instrumentName, MAX_DESC, moduleSummary, moduleUseText, withInfo } from '../../src/core/instrumentInfo';
import { freshIds, makeModule, sanitize } from '../../src/core/patch';
import { compactPatch } from '../../src/core/compactPatch';
import { makeClip, pasteClip } from '../../src/core/clipboard';
import { makeSub, ungroup } from '../../src/core/subpatch';
import { SubPath } from '../../src/core/subPath';
import type { Patch } from '../../src/core/types';
import { voicePatch } from '../fixtures';

const rack = (): Patch => ({ modules: [makeModule('vco', 'v1'), makeModule('vco', 'v2'), makeModule('vcf', 'f')], cables: [] });

describe('instrument name and description', () => {
  it('are set together, and an empty description is left out', () => {
    const p = withInfo(rack(), { name: 'Lead', desc: 'Bright' });
    expect([p.name, p.desc]).toEqual(['Lead', 'Bright']);
    expect('desc' in withInfo(p, { desc: '  ' })).toBe(false);
  });

  it('show Untitled for a rack without a name', () => {
    expect(instrumentName(rack())).toBe('Untitled');
    expect(instrumentName(withInfo(rack(), { name: '  ' }))).toBe('Untitled');
  });

  it('survive saving and loading, and fresh ids', () => {
    const p = withInfo(rack(), { name: 'Lead', desc: 'x'.repeat(MAX_DESC + 50) });
    const back = sanitize(JSON.parse(JSON.stringify(p)))!;
    expect(back.name).toBe('Lead');
    expect(back.desc).toHaveLength(MAX_DESC);
    expect(freshIds(back).desc).toBe(back.desc);
  });

  it('survive grouping modules into a sub-patch', () => {
    const p = withInfo(rack(), { name: 'Lead', desc: 'd' });
    const g = makeSub(p, ['v1', 'v2'], 'PAIR', 's1');
    expect(g && [g.name, g.desc]).toEqual(['Lead', 'd']);
  });
});

describe('instrument category', () => {
  it('is set and cleared, and survives saving', () => {
    const p = withInfo(rack(), { category: 'Leads' });
    expect(p.category).toBe('Leads');
    expect(sanitize(JSON.parse(JSON.stringify(p)))!.category).toBe('Leads');
    expect('category' in withInfo(p, { category: '' })).toBe(false);
  });

  it('keeps a category of your own, and drops one that is not text', () => {
    expect(sanitize({ ...rack(), category: 'Polka' })!.category).toBe('Polka');
    expect(sanitize({ ...rack(), category: 5 })!.category).toBeUndefined();
  });
});

describe('General MIDI program', () => {
  it('is set and cleared, and survives saving and share links', () => {
    const p = withInfo(rack(), { gm: 41 }), copy = (x: Patch) => sanitize(JSON.parse(JSON.stringify(x)))!;
    expect([copy(p).gm, copy(compactPatch(p)).gm, copy(withInfo(p, { gm: 'drums' })).gm]).toEqual([41, 41, 'drums']);
    expect(withInfo(p, { name: 'x' }).gm).toBe(41);
    expect('gm' in withInfo(p, { gm: null })).toBe(false);
    expect('gm' in sanitize({ ...rack(), gm: 200 })!).toBe(false);
  });
});

describe('used modules', () => {
  it('list each kind once with its count and colour, in rack order', () => {
    const uses = moduleSummary(rack());
    expect(uses.map(u => [u.name, u.count])).toEqual([['VCO', 2], ['VCF', 1]]);
    expect(uses.every(u => u.color.length > 0)).toBe(true);
    expect(uses.map(moduleUseText)).toEqual(['VCO ×2', 'VCF']);
    expect(moduleSummary({ modules: [], cables: [] })).toEqual([]);
  });

  it('list a sub-patch by its name, with the modules inside', () => {
    const g = makeSub(rack(), ['v1', 'v2'], 'PAIR', 's1')!;
    const sub = moduleSummary(g).find(u => u.name === 'PAIR');
    expect(sub && [sub.sub, moduleUseText(sub)]).toEqual([2, 'PAIR (sub-patch, 2 modules)']);
  });

  it('sum up what is inside a sub-patch, sub-patches within included', () => {
    const inner = makeSub(rack(), ['v1', 'v2'], 'PAIR', 's1')!;
    const outer = makeSub(inner, ['s1'], 'BOX', 's2')!;
    const box = moduleSummary(outer).find(u => u.name === 'BOX')!;
    expect(box.inner!.map(u => u.name)).toEqual(['PAIR']);
    expect(box.inner![0].inner!.map(u => [u.name, u.count])).toEqual([['VCO', 2]]);
  });
});

describe('edits that rebuild the rack keep its name, description, category and program', () => {
  const info = { name: 'Mine', desc: 'A voice.', category: 'Bass', gm: 39 };
  const named = (): Patch => ({ ...voicePatch(), ...info });
  const wrapped = () => makeSub(named(), ['vcf', 'env', 'vca'], 'AMP', 'amp');

  it('wrapping modules into a sub-patch and unpacking it', () => {
    expect(wrapped()).toMatchObject(info);
    expect(ungroup(wrapped(), 'amp', t => `${t}-new`).patch).toMatchObject(info);
  });

  it('removing a module inside a sub-patch that one of its jacks needs', () => {
    const p = SubPath.of(['amp']).update(wrapped(), q => ({ ...q, modules: q.modules.filter(m => m.id !== 'vca'), cables: [] }));
    expect(p.modules.find(m => m.id === 'amp')?.sub?.outs).toEqual([]); // the jack went, so the rack was rebuilt
    expect(p).toMatchObject(info);
  });

  it('pasting modules', () => {
    const p = named();
    expect(pasteClip(p, makeClip(p, ['vco']), null, true).patch).toMatchObject(info);
  });
});
