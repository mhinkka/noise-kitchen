// The menu of a clip: its groups, and that each entry is there once.
import { describe, expect, it } from 'vitest';
import { clipItems, type ClipMenuFacts } from '../../src/ui/tracks/clipMenu';

const facts: ClipMenuFacts = { repeats: false, gaps: false, crossfades: false, stacks: false, joins: false, splitAt: '2.1', follow: [], notes: true, linked: false, grid: () => ({ read: () => ({ entries: [] }), onChange: () => () => {} }) };
/** The entries by group, parted at the lines. */
const groups = (f: ClipMenuFacts) => clipItems(f).reduce<string[][]>((g, it) => (it.sep || !g.length ? [...g, [it.act]] : [...g.slice(0, -1), [...g[g.length - 1], it.act]]), []);

describe('the menu of a clip', () => {
  it('puts what belongs together in a recording side by side', () => {
    const take = { sample: 'smp-a', at: 0, secs: 4 };
    expect(groups({ ...facts, take })).toEqual([['edit'], ['louder', 'quieter', 'level'], ['fit', 'semis', 'back', 'repeat', 'whole'], ['split', 'loop'], ['melody', 'slice', 'sampleinfo', 'analyse', 'save'], ['copy', 'cut', 'dup'], ['grid'], ['remove']]);
    const all = groups({ ...facts, crossfades: true, take: { ...take, fadeIn: 1, rounds: { first: 1, each: 1, count: 2, now: 0 } } });
    expect(all.slice(1, 3)).toEqual([['louder', 'quieter', 'level', 'crossfade', 'nofades'], ['fit', 'semis', 'back', 'repeat', 'round', 'whole']]);
  });
  it('leaves out what the recording editor has no use for, and what a place in the grid cannot do', () => {
    const take = { sample: 'smp-a', at: 0, secs: 4 };
    expect(groups({ ...facts, take, where: 'editor' }).flat()).not.toContain('edit');
    expect(groups({ ...facts, take, where: 'slot' })).toEqual([['louder', 'quieter', 'level'], ['fit', 'semis', 'back', 'repeat', 'whole'], ['melody', 'sampleinfo', 'analyse', 'save'], ['remove']]);
  });
  it('offers to join several recordings', () => {
    expect(groups({ ...facts, take: { sample: 'smp-a', at: 0, secs: 4 }, joins: true }).find(g => g.includes('split'))).toEqual(['split', 'join', 'loop']);
  });
  it('offers to close gaps only where there are some', () => {
    expect(groups({ ...facts, gaps: true }).find(g => g.includes('split'))).toEqual(['split', 'gaps', 'loop']);
    expect(groups(facts).flat()).not.toContain('gaps');
  });
  it('has the ways of following the chords as a group of their own, if there are any', () => {
    expect(groups(facts)[0]).toEqual(['edit', 'repeat', 'humanize', 'bounce']);
    expect(groups({ ...facts, follow: [{ act: 'near', label: 'Near', sep: true }, { act: 'off', label: 'Off' }] })[1]).toEqual(['near', 'off']);
    expect(clipItems({ ...facts, splitAt: undefined }).find(i => i.act === 'split')!.disabled).toBe(true);
  });
});
