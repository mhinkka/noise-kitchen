// The menu of a clip: its groups, and that each entry is there once.
import { describe, expect, it } from 'vitest';
import { clipItems, type ClipMenuFacts } from '../../src/ui/tracks/clipMenu';
import type { GroupedItem } from '../../src/ui/moduleMenu';

const facts: ClipMenuFacts = { repeats: false, gaps: false, crossfades: false, stacks: false, joins: false, splitAt: '2.1', allSelected: false, follow: [], notes: true, linked: false, grid: () => ({ read: () => ({ entries: [] }), onChange: () => () => {} }) };
/** The entries by group, parted at the lines; a sub-menu as its name with what is in it. */
const groups = (f: ClipMenuFacts) => clipItems(f).reduce<string[][]>((g, it) => {
  const name = it.items ? `${it.label}: ${it.items.map(x => x.act).join(' ')}` : it.act;
  return it.sep || !g.length ? [...g, [name]] : [...g.slice(0, -1), [...g[g.length - 1], name]];
}, []);
/** Every entry, those in sub-menus too. */
const every = (f: ClipMenuFacts) => clipItems(f).flatMap<GroupedItem>(it => it.items ?? [it]);
const has = (f: ClipMenuFacts) => every(f).map(i => i.act), off = (f: ClipMenuFacts) => every(f).filter(i => i.disabled).map(i => i.act);
const take = { sample: 'smp-a', at: 0, secs: 4 };

describe('the menu of a clip', () => {
  it('has what is about the same thing in a sub-menu', () => {
    expect(groups({ ...facts, take })).toEqual([
      ['edit'], ['Beat: fit heard', 'Volume: louder quieter level', 'Pitch: semis tune', 'Notes: melody drums bass rebuild', 'Playback: back repeat loop', 'Sample: slice sampleinfo analyse save'],
      ['split', 'silence', 'whole'], ['copy', 'cut', 'dup'], ['grid'], ['remove', 'all']]);
    expect(groups(facts)).toEqual([['edit', 'humanize', 'bounce'], ['Playback: repeat loop'], ['split'], ['copy', 'cut', 'dup', 'duplinked'], ['grid', 'gridlinked'], ['remove', 'all']]);
    const more = { ...facts, crossfades: true, stacks: true, take: { ...take, levels: [[0, 0.5]] as const, fadeIn: 1, rounds: { first: 1, each: 1, count: 2, now: 0 } } };
    expect(groups(more)[1]).toEqual(expect.arrayContaining(['Volume: louder quieter level nolevels crossfade nofades', 'Takes: round stack onetake']));
  });
  it('makes takes of notes, and chooses and deletes them once there are some', () => {
    expect(groups({ ...facts, takes: { now: 0, count: 1 } })[1]).toEqual(['Playback: repeat loop', 'Takes: newtake emptytake']);
    const some = { ...facts, stacks: true, takes: { now: 1, count: 3 } };
    expect(groups(some)[1]).toContain('Takes: round stack newtake emptytake onetake');
    expect(has(some)).toContain('removeall');
  });
  it('leaves out what the recording editor has no use for, and what a place in the grid cannot do', () => {
    expect(has({ ...facts, take, where: 'editor' })).not.toContain('edit');
    expect(groups({ ...facts, take, where: 'slot' })).toEqual([['fit', 'Volume: louder quieter level', 'Pitch: semis tune', 'Playback: back repeat', 'Sample: sampleinfo analyse save'], ['whole'], ['remove']]);
  });
  it('begins with the beat in the recording editor, where a place in the grid can only be stretched', () => {
    const editor = { ...facts, take, where: 'editor' as const, hits: { grid: false, done: ['cuthits'] } };
    expect(groups(editor)[0][0]).toBe('Beat: cuthits onbeat stretchbeat fit heard');
    expect(off({ ...editor, unheard: 'It repeats.' })).toContain('heard');
    // Nothing was copied here, so there is nothing to paste
    expect(off(editor)).toEqual(['cuthits', 'onbeat', 'stretchbeat', 'paste']);
    expect(off({ ...editor, hits: { grid: true, done: [] } })).toEqual(['paste']);
    expect(off({ ...editor, allSelected: true, hits: { grid: true, done: ['stretchbeat'] } })).toEqual(['stretchbeat', 'paste', 'all']);
    expect(groups({ ...editor, where: 'slot' })[0][0]).toBe('Beat: stretchbeat fit');
    expect(has({ ...facts, take })).not.toContain('cuthits');
  });
  it('offers to join several recordings or clips of notes, and to close gaps only where there are some', () => {
    const join = (f: ClipMenuFacts) => every(f).find(i => i.act === 'join')?.label;
    expect([join({ ...facts, joins: true }), join({ ...facts, take, joins: true }), join(facts)]).toEqual(['Join into one clip', 'Join into one recording', undefined]);
    for (const f of [facts, { ...facts, take }]) expect(every({ ...f, joins: true, unjoined: 'Not these.' }).find(i => i.act === 'join')).toMatchObject({ disabled: true, tip: 'Not these.' });
    expect(groups({ ...facts, take, joins: true })).toContainEqual(['split', 'silence', 'join', 'whole']);
    expect(groups({ ...facts, gaps: true })).toContainEqual(['split', 'gaps']);
    expect(has(facts)).not.toContain('gaps');
  });
  it('has the ways of following the chords, if there are any, and those of linked clips', () => {
    expect(groups({ ...facts, follow: [{ act: 'near', label: 'Near' }, { act: 'off', label: 'Off' }] })[1]).toEqual(['Chords: near off', 'Playback: repeat loop']);
    expect(groups({ ...facts, linked: true })).toContainEqual(['Linked clips: selectlinked unlink']);
    expect(off({ ...facts, splitAt: undefined })).toEqual(['split']);
  });
});
