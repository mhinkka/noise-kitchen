// The list of samples in the samples window, and the ids of samples.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sampleCategories } from '../../src/core/categories';
import { SAMPLE_ID } from '../../src/core/audioClips';
import { isLoadedId, newSampleId } from '../../src/core/sampleId';
import { looseUnusedOf, onShelf, pickSamples, sortSamples, unusedOf, type SampleRow } from '../../src/core/sampleList';

const A: SampleRow = { id: 'a', name: 'Kick 10', builtin: false, category: 'Drums', size: 10, secs: 2, added: 5 };
const B: SampleRow = { id: 'b', name: 'kick 2', builtin: false, size: 30 };
const C: SampleRow = { id: 'c', name: 'Piano', builtin: true, category: undefined };
const ids = (r: SampleRow[]) => r.map(x => x.id).join('');

describe('the ids of samples', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('are GUIDs, told apart from anything else, and the short ones from before stay valid', () => {
    const id = newSampleId();
    expect(id).toMatch(/^smp-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(newSampleId()).not.toBe(id);
    for (const x of [id, 'smp-ab12cd34']) expect([isLoadedId(x), SAMPLE_ID.test(x)]).toEqual([true, true]);
    expect(isLoadedId('builtin:piano')).toBe(false);
  });
  it('are GUIDs also where the browser makes none itself', () => {
    const { crypto } = globalThis;
    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
    expect(newSampleId()).toMatch(/^smp-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('the list of samples', () => {
  it('knows those nothing uses, without the app’s own', () => {
    expect(unusedOf([A, B, C], id => (id === 'a' ? 2 : 0))).toEqual(['b']);
    expect(unusedOf([C], () => 0)).toEqual([]);
    expect(looseUnusedOf([{ ...A, category: undefined }, { ...B, category: 'Drums' }, C], () => 0)).toEqual(['a']);
  });
  it('shows those of a category whatever its case, those in none, and the app’s own', () => {
    const on = (s: Parameters<typeof onShelf>[1]) => ids([A, B, C].filter(r => onShelf(r, s)));
    expect([on('all'), on('none'), on('builtin'), on({ category: 'drums' })]).toEqual(['abc', 'b', 'c', 'a']);
  });
  it('is sorted either way, with what is not known last', () => {
    const by = (o: Parameters<typeof sortSamples>[1], down = false) => ids(sortSamples([C, A, B], o, down, id => (id === 'c' ? 2 : 0)));
    expect([by('name'), by('name', true), by('size'), by('size', true), by('secs'), by('uses', true)]).toEqual(['bac', 'cab', 'abc', 'bac', 'abc', 'cba']);
  });
  it('chooses one, one more or less, or all between two', () => {
    const shown = ['a', 'b', 'c', 'd'], pick = (chosen: string[], last: string | undefined, id: string, way: 'only' | 'toggle' | 'range') => [...pickSamples(shown, new Set(chosen), last, id, way)].join('');
    expect([pick(['a', 'b'], 'a', 'c', 'only'), pick(['a'], 'a', 'c', 'toggle'), pick(['a', 'c'], 'c', 'a', 'toggle')]).toEqual(['c', 'ac', 'c']);
    expect([pick(['d'], 'd', 'b', 'range').split('').sort().join(''), pick([], 'gone', 'b', 'range')]).toEqual(['bcd', 'b']);
  });
});

describe('the categories of samples', () => {
  it('are renamed in their place, but not onto another one', () => {
    expect(sampleCategories.rename(['A', 'B', 'C'], 'b', ' New ')).toEqual({ name: 'New', list: ['A', 'New', 'C'] });
    expect(sampleCategories.rename(['A', 'B'], 'B', 'b')).toEqual({ name: 'b', list: ['A', 'b'] });
    expect(sampleCategories.rename(['A', 'B'], 'B', 'a')).toHaveProperty('error');
  });
  it('can be many', () => {
    expect(sampleCategories.tidyOwn(Array.from({ length: 600 }, (_, i) => `c${i}`))).toHaveLength(500);
  });
});
