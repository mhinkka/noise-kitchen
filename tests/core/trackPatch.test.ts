// Patching from the track (core/trackPatch.ts), and the chord as pitches to patch (core/songNotes.ts).
import { describe, expect, it } from 'vitest';
import { patchFromTrack, sourcesFor, TRACK_SOURCES } from '../../src/core/trackPatch';
import { chordToPatch } from '../../src/core/songNotes';
import { makeChord } from '../../src/core/chords';
import { getDef } from '../../src/modules';
import { build } from '../../src/presetKit';

describe('patching from the track', () => {
  const p = build([['seq', 'seq'], ['vco', 'vco']], 'seq.voct>vco.voct'), cable = { id: 'new', color: '#fff' };

  it('offers every jack of TRACK IN once, those of the input’s kind first', () => {
    expect(TRACK_SOURCES.map(s => s.jack).sort()).toEqual(getDef('trackin').outputs.map(o => o.id).sort());
    expect(sourcesFor('gate').fitting.map(s => s.jack)).toEqual(['gate', 'pg', 'clk', 'reset', 'run']);
    expect(sourcesFor('audio').fitting).toEqual([]);
  });

  it('adds TRACK IN where there is none, and uses the one there is', () => {
    const one = patchFromTrack(p, 'voct', { m: 'seq', p: 'offs' }, cable);
    expect(one.patch.modules.map(m => m.type)).toEqual(['trackin', 'seq', 'vco']);
    expect(one.patch.cables[1]).toMatchObject({ id: 'new', from: { m: one.added, p: 'voct' }, to: { m: 'seq', p: 'offs' } });
    expect(one.tookNotes).toBe(true);
    const two = patchFromTrack(one.patch, 'vel', { m: 'vco', p: 'fm' }, { ...cable, id: 'c2' });
    expect(two).toMatchObject({ tookNotes: false });
    expect(two.added).toBeUndefined();
    expect(two.patch.modules).toHaveLength(3);
  });

  it('says nothing of the notes for a clock', () => expect(patchFromTrack(p, 'clk', { m: 'seq', p: 'clk' }, cable).tookNotes).toBe(false));
});

describe('the chord as pitches to patch', () => {
  const at = (chords: { root: number; kind: 'min' | 'maj9' | 'none'; bass?: number; beat: number }[], key?: { root: number; scale: 'minor' }) => chordToPatch({ chords, key }, 0);
  it('is the root and four notes of the chord', () => {
    const [root, ...notes] = at([{ beat: 0, ...makeChord(9, 'min') } as never]);
    expect(root).toBe(69);
    expect(notes).toHaveLength(4);
    expect(new Set(notes.map(n => n % 12))).toEqual(new Set([9, 0, 4]));
  });
  it('never has more than four, also over a foreign bass', () => expect(at([{ beat: 0, root: 0, kind: 'maj9', bass: 5 }])).toHaveLength(5));
  it('is the first chord of the key where there is none, and C without a key', () => {
    expect(at([{ beat: 0, root: 0, kind: 'none' }], { root: 2, scale: 'minor' })[0]).toBe(62);
    expect(at([])[0]).toBe(60);
  });
});
