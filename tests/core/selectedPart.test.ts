// The selected part of a take or a recording, which is kept in the song so that Undo covers it.
import { describe, expect, it } from 'vitest';
import { rowPartOf, wavePartOf, withPart } from '../../src/core/selectedPart';
import { changeInSlot, slotSong } from '../../src/core/slotSong';
import { sanitizeSong, songFromPatch, type Clip, type Song } from '../../src/core/song';
import { compactSong } from '../../src/core/songShare';
import { voicePatch } from '../fixtures';

const song: Song = songFromPatch(voicePatch()), id = song.tracks[0].id;
const again = (s: Song) => sanitizeSong(JSON.parse(JSON.stringify(s)))!;

describe('The selected part', () => {
  it('is one at a time, in a row of takes or over the waves', () => {
    const row = withPart(song, { trackId: id, row: 1, from: 2, to: 4 }), wave = withPart(row, { trackId: id, from: 1, to: 3 });
    expect([rowPartOf(row, id)?.row, wavePartOf(row, id)]).toEqual([1, undefined]);
    expect([rowPartOf(wave, id), wavePartOf(wave, id)?.to]).toEqual([null, 3]);
    expect(rowPartOf(row, 'another')).toBeNull();
    expect(withPart(wave, null)).toEqual(song);
  });

  it('makes no other song of the same part, so that there is no step to undo', () => {
    const s = withPart(song, { trackId: id, row: 0, from: 0, to: 4 });
    expect(withPart(s, { trackId: id, row: 0, from: 0, to: 4 })).toBe(s);
    expect(withPart(song, null)).toBe(song);
  });

  it('is kept with the song, if it is sound, but not in a link', () => {
    const s = withPart(song, { trackId: id, row: 1, from: 2, to: 4 });
    expect(rowPartOf(again(s), again(s).tracks[0].id)).toMatchObject({ row: 1, from: 2, to: 4 });
    for (const bad of [{ trackId: 'gone', from: 0, to: 1 }, { trackId: id, from: 3, to: 1 }, { trackId: id, from: 0 }, 5]) expect(again({ ...song, part: bad as never }).part).toBeUndefined();
    expect('part' in compactSong(s)).toBe(false);
  });

  it('of a clip of the grid shows only in the editor of that clip', () => {
    const clip: Clip = { id: 'c', kind: 'notes', start: 0, length: 4, notes: [] };
    const grid: Song = { ...song, scenes: [{ id: 's' }] as Song['scenes'], tracks: [{ ...song.tracks[0], slots: { s: clip } }] };
    const s = changeInSlot(grid, 'c', x => withPart(x, { trackId: id, from: 1, to: 2 }));
    expect(wavePartOf(s, id)).toBeUndefined();
    expect(wavePartOf(slotSong(s, 'c')!, id)).toMatchObject({ from: 1, to: 2 });
    expect(s.tracks).toBe(grid.tracks);
    expect(changeInSlot(s, 'c', x => withPart(x, null)).part).toBeUndefined();
    // One on the timeline is not seen there, and stays
    const line = withPart(grid, { trackId: id, from: 1, to: 2 });
    expect(slotSong(line, 'c')!.part).toBeUndefined();
    expect(changeInSlot(line, 'c', x => ({ ...x }))).toBe(line);
  });
});
