import { describe, expect, it } from 'vitest';
import { mixTrack, renameTrack } from '../../src/core/song';
import { UndoParts } from '../../src/core/undoParts';
import { EXAMPLE_SONGS } from '../../src/songs';

describe('UndoParts', () => {
  const song = EXAMPLE_SONGS.find(e => e.name === 'Eisenherz')!.make(), louder = mixTrack(song, song.tracks[1].id, { vol: 0.3 });
  /** A store that the changes are made in, whose values are copies, as in a database. */
  const store = () => { const kept = new Map<string, unknown>(); return { kept, change: ({ fresh, gone }: ReturnType<UndoParts['store']>) => { gone.forEach(id => kept.delete(id)); fresh.forEach((x, id) => kept.set(id, structuredClone(x))); } }; };

  it('stores for a change only the song and the track it made anew', () => {
    const p = new UndoParts();
    expect(p.store([song]).fresh.size).toBeGreaterThan(20);
    const next = p.store([louder, song]);
    expect([next.fresh.size, next.gone]).toEqual([2, []]);
    expect(JSON.stringify([...next.fresh.values()]).length).toBeLessThan(10_000);
    expect(p.store([louder, song]).fresh.size).toBe(0);
  });

  it('gives back the same songs, sharing what they shared, and goes on from there without storing them again', () => {
    const p = new UndoParts(), { kept, change } = store(), first = p.store([louder, song]);
    change(first);
    const q = new UndoParts(), [a, b] = q.load(first.songs, kept);
    expect([a, b]).toEqual([louder, song]);
    expect(a.tracks.map((t, i) => t === b.tracks[i])).toEqual(song.tracks.map((_, i) => i !== 1));
    expect([a.tracks[1].instrument === b.tracks[1].instrument, a.lyrics === b.lyrics]).toEqual([true, true]);
    const named = renameTrack(a, a.tracks[0].id, 'New'), more = q.store([named, a]);
    expect([more.fresh.size, more.gone.length, [...more.fresh.keys()].some(id => kept.has(id))]).toEqual([2, 2, false]); // gone: the older song and its track
  });

  it('stores a part again that was let go of and comes back', () => {
    const p = new UndoParts(), { kept, change } = store();
    change(p.store([louder, song])); change(p.store([louder]));
    const back = p.store([song]);
    change(back);
    expect(new UndoParts().load(back.songs, kept)).toEqual([song]);
  });

  it('refuses a log with a part missing', () => {
    const p = new UndoParts(), { kept, change } = store(), first = p.store([song]);
    change(first);
    kept.delete('5');
    expect(() => new UndoParts().load(first.songs, kept)).toThrow(/missing/);
  });
});
