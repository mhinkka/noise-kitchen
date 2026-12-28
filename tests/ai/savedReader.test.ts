import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { assistantPrompt, readDocs } from '../../src/ai/guide';
import { SavedReader } from '../../src/ai/savedReader';
import { makeModule } from '../../src/core/patch';
import type { Shelf } from '../../src/core/savings';
import { savedHere } from '../../src/ui/ai/browserKept';

beforeEach(() => {
  const kept = new Map<string, string>();
  globalThis.localStorage = {
    getItem: k => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: k => { kept.delete(k); },
    clear: () => kept.clear(), key: i => [...kept.keys()][i] ?? null, get length() { return kept.size; },
  } as Storage;
});
afterEach(() => { delete (globalThis as { localStorage?: Storage }).localStorage; });

describe('what the assistant reads of the app', () => {
  it('finds a module’s documentation by type or name, with its knobs by label', () => {
    const d = readDocs('vcf', null) as { name: string; knobs: Record<string, string> };
    expect(d.name).toBe('VCF');
    expect(Object.keys(d.knobs)).toContain('Cutoff');
    expect(readDocs('Vcf', null)).toEqual(d);
    expect(readDocs('nothing', null)).toMatchObject({ error: expect.stringMatching(/no module/) });
  });
  it('finds a section of the user guide by its heading', () => {
    expect(readDocs(null, 'getting started')).toMatchObject({ section: 'Getting started', text: expect.stringMatching(/^## Getting started/) });
    expect(readDocs(null, null)).toMatchObject({ guideSections: expect.arrayContaining(['Features', 'Modules']) });
  });
  it('lists what is saved and the examples', () => {
    expect(savedHere.all()).toMatchObject({ mySongs: [], myInstruments: [], exampleSongs: expect.arrayContaining(['Greensleeves']) });
  });
  it('gives the same system prompt every time, with the guide and every module', () => {
    const p = assistantPrompt();
    expect(p).toBe(assistantPrompt());
    expect(p).toContain('## Getting started');
    expect(p).toContain('VCF (vcf):');
  });
});

describe('what is kept somewhere other than a browser', () => {
  /** A shelf in memory, as a program without a browser could have one. */
  const shelf = <T,>(...items: { name: string; value: T }[]): Shelf<T> => ({
    read: () => items.map(x => ({ ...x, saved: '' })), saveUndoably: () => null, takeOut: () => null,
  });
  const reader = new SavedReader({
    songs: shelf(), instruments: shelf({ name: 'Mine', value: { name: 'Mine', modules: [makeModule('vco', 'vco1')], cables: [] } }),
    samples: () => [{ id: 'x1', name: 'Bell', builtin: false }], sampleFacts: () => ({ root: 60 }), moduleLibraries: () => [],
  });

  it('is read the same way', () => {
    expect(reader.all()).toMatchObject({ myInstruments: [{ name: 'Mine' }], samplesByCategory: { 'No category': ['Bell [x1]'] } });
    expect(reader.instrument('mine')?.modules).toHaveLength(1);
    expect(reader.instrument('mine', true)).toBeUndefined();
    expect(reader.instrument('basic voice', true)?.builtin).toBe('Basic voice');
    expect(reader.sample('bell')).toEqual({ id: 'x1', name: 'Bell', root: 60, loop: undefined });
    expect(reader.instrumentList()).toMatch(/^mine: Mine\n/);
  });
});
