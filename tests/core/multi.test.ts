// MULTI's zones: which plays a note, adding them, the notes in names, and keeping them through files, links, presets and the lists of samples used.
import { describe, expect, it } from 'vitest';
import { addZone, changeZone, EMPTY_MULTI, MAX_ZONES, noteInName, sanitizeMulti, zoneAt, zoneIndexOf, zoneShift, type Multi } from '../../src/core/multi';
import { applyPreset, checkPresetState, presetOf } from '../../src/core/modulePresets';
import { freshIds, makeModule, sanitize } from '../../src/core/patch';
import { samplesOfSong } from '../../src/core/sampleUse';
import { readShareHash, shareUrl } from '../../src/core/shareLink';
import { songFromPatch } from '../../src/core/song';
import { sampleIds } from '../../src/core/subpatch';
import type { Patch } from '../../src/core/types';
import { emptySub } from '../sampleFixtures';

const all = (...zones: Parameters<typeof addZone>[1][]) => zones.reduce((m, z) => addZone(m, z).multi, EMPTY_MULTI);
const ranges = (m: Multi) => m.zones.map(z => [z.sample, z.low, z.high, z.root]);

describe('zones', () => {
  it('are found again by a note after a change, also among others of the same sample', () => {
    const m = all({ sample: 'a', root: 48 }, { sample: 'a', root: 72 }, { sample: 'b', root: 60 }), top = m.zones.findIndex(z => z.root === 72), was = m.zones[top];
    expect(zoneIndexOf(m.zones, was)).toBe(top);
    for (const change of [{ gain: 0.5 }, { root: 70 }, { low: was.low + 1 }, { loop: { from: 0, to: 9, kind: 'forward' as const } }]) expect(zoneIndexOf(changeZone(m, top, change).zones, was)).toBe(top);
    expect(zoneIndexOf(m.zones.filter(z => z !== was), was)).toBe(-1);
  });

  it('share the keys halfway between their root notes', () => {
    expect(ranges(all({ sample: 'c4', root: 60 }, { sample: 'c2', root: 36 }, { sample: 'c3', root: 48 }))).toEqual([['c2', 0, 42, 36], ['c3', 43, 54, 48], ['c4', 55, 127, 60]]);
  });

  it('get a key each where no note is known, from C4', () => {
    const m = all({ sample: 'kick' }, { sample: 'snare' }, { sample: 'hat' });
    expect(ranges(m)).toEqual([['kick', 0, 60, 60], ['snare', 61, 61, 61], ['hat', 62, 127, 62]]);
    expect([0, 60, 61, 127].map(n => zoneAt(m, n)?.sample)).toEqual(['kick', 'kick', 'snare', 'hat']);
  });

  it('share the keys of one at the same note', () => {
    expect(ranges(all({ sample: 'soft', root: 48 }, { sample: 'top', root: 72 }, { sample: 'hard', root: 48 }))).toEqual([['soft', 0, 30, 48], ['hard', 31, 60, 48], ['top', 61, 127, 72]]);
  });

  it('are at most sixteen, and say when there is no room', () => {
    const m = all(...Array.from({ length: 20 }, (_, i) => ({ sample: `s${i}` })));
    expect(m.zones).toHaveLength(MAX_ZONES);
    expect(addZone(m, { sample: 'more' }).index).toBe(-1);
  });

  it('keep their lowest note below the highest, and are silent outside', () => {
    const m = changeZone(changeZone(all({ sample: 'a' }), 0, { high: 50 }), 0, { low: 70 });
    expect(ranges(m)).toEqual([['a', 70, 70, 60]]);
    expect(zoneAt(m, 69)).toBeUndefined();
    expect(zoneShift({ ...m.zones[0], root: 48, cents: 50 })).toBe(12.5);
  });

  it('find the note in a file’s name', () => {
    expect(['Piano C4', 'cello_Bb2.wav', 'Rhodes-F#3-soft', 'a1', 'Drum loop 120', 'Bass', 'Grade A', 'x C9', 'C-1'].map(noteInName)).toEqual([60, 46, 54, 33, undefined, undefined, undefined, 120, 0]);
  });
});

describe('what MULTI plays', () => {
  const multi: Multi = { zones: [{ sample: 'smp-a', low: 0, high: 60, root: 48, cents: -3, gain: 0.5, pan: -0.5, loop: { from: 10, to: 42, kind: 'both' } }, { sample: 'smp-b', low: 61, high: 127, root: 72, cents: 0, gain: 1, pan: 0 }], vol: { points: [[0, 1], [1, 0]], hold: 0 } };
  const module = { ...makeModule('multi', 'm'), multi }, patch: Patch = { modules: [module, makeModule('audio', 'out')], cables: [] };

  it('is kept by files, links, copies and module presets', async () => {
    expect(sanitize(JSON.parse(JSON.stringify(patch)))).toEqual(patch);
    expect((await readShareHash(new URL(await shareUrl(patch, 'x', 'https://a.b/')).hash))!.patch.modules[0].multi).toEqual(multi);
    expect(freshIds(patch).modules[0].multi).toEqual(multi);
    const kept = checkPresetState(JSON.parse(JSON.stringify(presetOf(module))))!;
    expect(applyPreset({ modules: [makeModule('multi', 'x')], cables: [] }, 'x', kept).modules[0].multi).toEqual(multi);
  });

  it('counts as using all its samples, inside a sub-patch too', () => {
    expect(sampleIds(patch)).toEqual(['smp-a', 'smp-b']);
    expect([...samplesOfSong(songFromPatch({ modules: [emptySub(patch)], cables: [] }))]).toEqual(['smp-a', 'smp-b']);
  });

  it('is checked when read back', () => {
    expect(sanitizeMulti({ zones: [{ sample: 'a', low: 90, high: 3, root: 'x', gain: 99, pan: null, loop: { from: 9, to: 9 } }, { low: 3 }, 7] }))
      .toEqual({ zones: [{ sample: 'a', low: 90, high: 90, root: 60, cents: 0, gain: 2, pan: 0 }] });
    for (const bad of [null, 1, 'x', {}, { zones: 5 }]) expect(sanitizeMulti(bad)).toBeUndefined();
    expect(sanitize({ modules: [{ ...makeModule('vco', 'v'), multi }], cables: [] })!.modules[0].multi).toBeUndefined();
  });
});
