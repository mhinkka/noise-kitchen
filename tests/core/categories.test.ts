import { describe, expect, it } from 'vitest';
import { addOwnCategory, categoryOrder, isBuiltinCategory, removeOwnCategory, tidyCategory, tidyOwnCategories } from '../../src/core/categories';

describe('instrument categories', () => {
  it('tidies names, keeping the built-in spelling', () => {
    expect(tidyCategory('  Lo-fi  ')).toBe('Lo-fi');
    expect(tidyCategory('bass')).toBe('Bass');
    expect(tidyCategory('   ')).toBeUndefined();
    expect(tidyCategory(7)).toBeUndefined();
  });

  it('adds your own, but not a duplicate or a built-in one', () => {
    expect(addOwnCategory([], ' Lo-fi ')).toEqual({ list: ['Lo-fi'] });
    expect(addOwnCategory(['Lo-fi'], 'LO-FI')).toHaveProperty('error');
    expect(addOwnCategory([], 'leads')).toHaveProperty('error');
    expect(addOwnCategory([], '')).toHaveProperty('error');
  });

  it('deletes your own, and never a built-in one', () => {
    expect(removeOwnCategory(['Lo-fi', 'Drones'], 'lo-fi')).toEqual(['Drones']);
    expect(isBuiltinCategory('Bass')).toBe(true);
    expect(tidyOwnCategories(['Bass', 'Drones', 'drones', 3, ''])).toEqual(['Drones']);
  });

  it('orders Getting started first, then the rest alphabetically, each once', () => {
    expect(categoryOrder(['Leads', 'Getting started', 'Ambient', 'leads'])).toEqual(['Getting started', 'Ambient', 'Leads']);
  });
});
