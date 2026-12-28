import { describe, expect, it } from 'vitest';
import { editSong, type EditWorld } from '../../src/core/ai/operations';
import { shared } from '../../src/core/shared';
import { EXAMPLE_SONGS } from '../../src/songs';

describe('shared', () => {
  const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x));

  it('gives back the same object where nothing changed, and new ones only on the way to a change', () => {
    const a = { x: { deep: [1, 2] }, list: [{ id: 'a', v: { n: 1 } }, { id: 'b', v: { n: 2 } }] };
    expect(shared(a, copy(a))).toBe(a);
    const b = copy(a);
    b.list[1].v.n = 3;
    const c = shared(a, b);
    expect(c).toEqual(b);
    expect([c === (a as object), c.x === a.x, c.list[0] === a.list[0], c.list[1] === a.list[1]]).toEqual([false, true, true, false]);
  });

  it('finds parts by their id when others come, go or change places', () => {
    const a = [{ id: 'a' }, { id: 'b' }, { id: 'c' }], out = shared(a, [{ id: 'c' }, { id: 'new' }, { id: 'a' }]);
    expect(out).toEqual([{ id: 'c' }, { id: 'new' }, { id: 'a' }]);
    expect([out[0] === a[2], out[2] === a[0]]).toEqual([true, true]);
  });

  it('never makes one object of two equal ones in a list, as notes are known by being the same object', () => {
    const [n, m] = [{ pitch: 60 }, { pitch: 60 }], out = shared([{ pitch: 50 }, n, m], [n, m, { pitch: 70 }]);
    expect(new Set(out).size).toBe(3);
  });

  it('tells a key gone, one that is undefined, and a list from an object', () => {
    for (const [x, y] of [[{ a: 1, b: 2 }, { a: 1 }], [{ a: 1 }, { b: undefined }], [{}, []], [null, {}]]) expect(shared(x, y)).toStrictEqual(y);
  });

  it('has the assistant’s edits leave the rest of a song as it is, so that undo stays small', () => {
    const world: EditWorld = { instrument: () => undefined, moduleType: () => undefined, sample: () => undefined, trackPalette: [], cablePalette: [] };
    const s = EXAMPLE_SONGS.find(e => e.name === 'Eisenherz')!.make(), after = editSong(s, [{ op: 'mix', track: s.tracks[2].id, volume: 50 }], world).song;
    expect(after.tracks.map((t, i) => t === s.tracks[i])).toEqual(s.tracks.map((_, i) => i !== 2));
    expect([after.tracks[2].instrument, after.tracks[2].clips, after.lyrics]).toEqual([s.tracks[2].instrument, s.tracks[2].clips, s.lyrics]);
    expect(after.tracks[2].clips).toBe(s.tracks[2].clips);
  });
});
