// The lists songs and instruments are chosen from: by category, the user's own, and by name.
import { describe, expect, it } from 'vitest';
import { songCategories } from '../../src/core/categories';
import { Choices, type Choice } from '../../src/ui/choices';
import type { MenuEntry } from '../../src/ui/menuLists';

const choice = (name: string, category?: string, mine = false): Choice<string> =>
  ({ name, category, mine, value: name, entry: () => ({ key: (mine ? 'my:' : '') + name, label: name, onSelect: () => { /* nothing */ } }) });
const some = [choice('Waves', 'Ambient'), choice('Bells', 'Ambient'), choice('Canon', 'Classical'), choice('Ebb', 'ambient', true), choice('Wavelet', undefined, true)];
const words = { saved: 'Mine', none: 'none', placeholder: '', noMatch: '', emptyCategory: '' }, all = new Choices(some, songCategories, words);
/** Headings in brackets, and entries by name. */
const read = (list: MenuEntry[]) => list.map(e => (e.kind === 'head' ? `[${e.label}]` : e.label));

describe('Choices', () => {
  it('lists categories in use, the examples in each before the user’s own', () => {
    expect(all.categories().map(c => [c.label, read(c.items)])).toEqual([['Ambient', ['Bells', 'Waves', '[Mine]', 'Ebb']], ['Classical', ['Canon']]]);
    expect(all.categories(['Pop & rock']).map(c => c.label)).toEqual(['Ambient', 'Classical', 'Pop & rock']);
    expect(read(all.saved().items)).toEqual(['Ebb', 'Wavelet']);
  });

  it('puts the user’s own first where the examples have a heading, also in a search', () => {
    const own = new Choices(some, songCategories, { ...words, examples: 'Presets' });
    expect(own.categories().map(c => read(c.items))).toEqual([['[Mine]', 'Ebb', '[Presets]', 'Bells', 'Waves'], ['Canon']]);
    expect(read(own.search().find('b'))).toEqual(['[Ambient]', 'Ebb', 'Bells']);
  });

  it('gives each thing exactly the colour of its category, in the lists and in a search', () => {
    for (const c of all.categories()) {
      expect(c.color).toBe(songCategories.color(c.label));
      for (const e of c.items) if (e.kind !== 'head') expect(e.color).toBe(c.color);
    }
    const [head, waves] = all.search().find('waves');
    expect([head.color, waves.color]).toEqual(Array(2).fill(songCategories.color('Ambient')));
  });

  it('finds by a part of the name, under headings, those without a category last', () => {
    expect(read(all.search().find(' WAVE '))).toEqual(['[Ambient]', 'Waves', '[Mine]', 'Wavelet']);
    expect(all.search().find('zzz')).toEqual([]);
  });
});
