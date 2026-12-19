import { describe, expect, it } from 'vitest';
import { addRecent, libSubKey, MAX_RECENT, mySubKey, parseKey, tidyShortlists, toggleFavourite } from '../../src/core/moduleFavourites';

describe('module favourites', () => {
  it('star and unstar a type', () => {
    const f = toggleFavourite([], 'vco');
    expect(f).toEqual(['vco']);
    expect(toggleFavourite(f, 'vco')).toEqual([]);
  });

  it('keep recent additions newest first, once each, at most MAX_RECENT', () => {
    let r: string[] = [];
    for (const t of ['vco', 'vcf', 'vca', 'vco', 'adsr', 'lfo', 'mult', 'div']) r = addRecent(r, t);
    expect(r).toEqual(['div', 'mult', 'lfo', 'adsr', 'vco'].slice(0, MAX_RECENT));
  });

  it('drop unknown, repeated and damaged entries when read back', () => {
    const known = (t: string) => ['vco', 'vcf'].includes(t);
    expect(tidyShortlists({ favourites: ['vco', 'gone', 'vco', 3], recent: 'x' }, known)).toEqual({ favourites: ['vco'], recent: [] });
    expect(tidyShortlists(null, known)).toEqual({ favourites: [], recent: [] });
  });

  it('name sub-patches apart from module types, and read the keys back', () => {
    expect(parseKey('vco')).toEqual({ kind: 'type', type: 'vco' });
    expect(parseKey(mySubKey('Bass: one'))).toEqual({ kind: 'sub', name: 'Bass: one' });
    expect(parseKey(libSubKey('My/lib', 'Drums'))).toEqual({ kind: 'libsub', library: 'My/lib', name: 'Drums' });
    expect(parseKey('libsub:{broken')).toBeNull();
    expect(mySubKey('VCO')).not.toBe('VCO');
  });

  it('drop a sub-patch that is gone', () => {
    const here = mySubKey('Kept'), gone = mySubKey('Deleted');
    expect(tidyShortlists({ favourites: [here, gone, 'vco'] }, k => k !== gone).favourites).toEqual([here, 'vco']);
  });
});
