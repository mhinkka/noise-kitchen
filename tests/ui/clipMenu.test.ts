// The menu of a clip: its groups, and that each entry is there once.
import { describe, expect, it } from 'vitest';
import { clipItems, type ClipMenuFacts } from '../../src/ui/tracks/clipMenu';

const facts: ClipMenuFacts = { repeats: false, crossfades: false, stacks: false, splitAt: '2.1', follow: [], notes: true, linked: false, grid: () => ({ read: () => ({ entries: [] }), onChange: () => () => {} }) };
/** The entries by group, parted at the lines. */
const groups = (f: ClipMenuFacts) => clipItems(f).reduce<string[][]>((g, it) => (it.sep || !g.length ? [...g, [it.act]] : [...g.slice(0, -1), [...g[g.length - 1], it.act]]), []);

describe('the menu of a clip', () => {
  it('puts what belongs together in a recording side by side', () => {
    const take = { sample: 'smp-a', at: 0, secs: 4 };
    expect(groups({ ...facts, take })).toEqual([['louder', 'quieter', 'level'], ['fit', 'repeat', 'whole'], ['split', 'loop'], ['melody', 'sampleinfo', 'analyse', 'save'], ['copy', 'cut', 'dup'], ['grid'], ['remove']]);
    const all = groups({ ...facts, crossfades: true, take: { ...take, fadeIn: 1, rounds: { first: 1, each: 1, count: 2, now: 0 } } });
    expect(all.slice(0, 2)).toEqual([['louder', 'quieter', 'level', 'crossfade', 'nofades'], ['fit', 'repeat', 'round', 'whole']]);
  });
  it('has the ways of following the chords as a group of their own, if there are any', () => {
    expect(groups(facts)[0]).toEqual(['edit', 'repeat', 'humanize', 'bounce']);
    expect(groups({ ...facts, follow: [{ act: 'near', label: 'Near', sep: true }, { act: 'off', label: 'Off' }] })[1]).toEqual(['near', 'off']);
    expect(clipItems({ ...facts, splitAt: undefined }).find(i => i.act === 'split')!.disabled).toBe(true);
  });
});
