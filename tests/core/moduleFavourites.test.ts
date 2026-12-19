import { describe, expect, it } from 'vitest';
import { addRecent, MAX_RECENT, tidyShortlists, toggleFavourite } from '../../src/core/moduleFavourites';
import type { ModType } from '../../src/core/types';

describe('module favourites', () => {
  it('star and unstar a type', () => {
    const f = toggleFavourite([], 'vco');
    expect(f).toEqual(['vco']);
    expect(toggleFavourite(f, 'vco')).toEqual([]);
  });

  it('keep recent additions newest first, once each, at most MAX_RECENT', () => {
    let r: ModType[] = [];
    for (const t of ['vco', 'vcf', 'vca', 'vco', 'adsr', 'lfo', 'mult', 'div'] as ModType[]) r = addRecent(r, t);
    expect(r).toEqual(['div', 'mult', 'lfo', 'adsr', 'vco'].slice(0, MAX_RECENT));
  });

  it('drop unknown, repeated and damaged entries when read back', () => {
    const known = (t: string) => ['vco', 'vcf'].includes(t);
    expect(tidyShortlists({ favourites: ['vco', 'gone', 'vco', 3], recent: 'x' }, known)).toEqual({ favourites: ['vco'], recent: [] });
    expect(tidyShortlists(null, known)).toEqual({ favourites: [], recent: [] });
  });
});
