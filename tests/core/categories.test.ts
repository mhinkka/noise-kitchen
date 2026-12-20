import { describe, expect, it } from 'vitest';
import { instrumentCategories as rules, songCategories, tidyCategory } from '../../src/core/categories';

describe('instrument categories', () => {
  it('tidies names, keeping the built-in spelling', () => {
    expect(tidyCategory('  Lo-fi  ')).toBe('Lo-fi');
    expect(tidyCategory('bass')).toBe('Bass');
    expect(tidyCategory('   ')).toBeUndefined();
    expect(tidyCategory(7)).toBeUndefined();
  });

  it('adds your own, but not a duplicate or a built-in one', () => {
    expect(rules.add([], ' Lo-fi ')).toEqual({ list: ['Lo-fi'] });
    expect(rules.add(['Lo-fi'], 'LO-FI')).toHaveProperty('error');
    expect(rules.add([], 'leads')).toHaveProperty('error');
    expect(rules.add([], '')).toHaveProperty('error');
  });

  it('deletes your own, and never a built-in one', () => {
    expect(rules.remove(['Lo-fi', 'Drones'], 'lo-fi')).toEqual(['Drones']);
    expect(rules.isBuiltin('Bass')).toBe(true);
    expect(rules.tidyOwn(['Bass', 'Drones', 'drones', 3, ''])).toEqual(['Drones']);
  });

  it('orders Getting started first, then the rest alphabetically, each once', () => {
    expect(rules.order(['Leads', 'Getting started', 'Ambient', 'leads'])).toEqual(['Getting started', 'Ambient', 'Leads']);
  });
});

describe('song categories', () => {
  it('have built-in ones of their own, in alphabetical order', () => {
    expect(songCategories.tidy('classical')).toBe('Classical');
    expect(songCategories.isBuiltin('Bass')).toBe(false);
    expect(songCategories.order(['Pop & rock', 'Sketches', 'Ambient'])).toEqual(['Ambient', 'Pop & rock', 'Sketches']);
  });

});

describe.each([['instrument', rules], ['song', songCategories]] as const)('%s category colours', (_, kind) => {
  it('are one for each, the same however a name is written, and grey for none', () => {
    const colors = kind.builtin.map(c => kind.color(c)), [first] = kind.builtin;
    expect(new Set(colors).size).toBe(colors.length);
    expect(kind.color(` ${first.toLowerCase()} `)).toBe(kind.color(first));
    for (const name of ['Sketches', 'Drones', 'Lo-fi', 'Tests', 'For Anna']) {
      expect(kind.color(name.toUpperCase())).toBe(kind.color(name));
      expect([...colors, kind.color('')]).not.toContain(kind.color(name));
    }
    expect(kind.color(undefined)).toBe(kind.color(''));
  });
});
