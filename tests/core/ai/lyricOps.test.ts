// The assistant's operation on lyrics, and how it reads them.
import { describe, expect, it } from 'vitest';
import { KeepRule } from '../../../src/core/ai/keepRule';
import { editSong, type EditWorld } from '../../../src/core/ai/operations';
import { describeSong } from '../../../src/core/ai/songReader';
import { songFromPatch, type Song } from '../../../src/core/song';
import { voicePatch } from '../../fixtures';

const world: EditWorld = { instrument: () => undefined, moduleType: () => undefined, sample: () => undefined, trackPalette: ['#111111'], cablePalette: ['#abcdef'] };
const set = (s: Song, ...lines: unknown[]) => editSong(s, [{ op: 'setLyrics', lines }], world);
const plain = songFromPatch(voicePatch()), sung = set(plain, { text: 'One', bar: 2 }, '', { text: 'Two', bar: 3.5 }, { text: '', bar: 5 }, 'Later').song;

describe('the assistant’s setLyrics', () => {
  it('sets lines with their bars, which read_song gives back', () => {
    expect(sung.lyrics).toEqual([{ text: 'One', beat: 4 }, { text: '' }, { text: 'Two', beat: 10 }, { text: '', beat: 16 }, { text: 'Later' }]);
    expect(describeSong(sung).lyrics).toEqual(['bar 2: One', '', 'bar 3.5: Two', 'bar 5: (nobody sings from here)', 'no time: Later']);
  });
  it('leaves the times of lines that stay, and removes all with an empty list', () => {
    expect(set(sung, 'One', '', 'Two', { text: 'New', bar: 6 }).song.lyrics).toEqual([{ text: 'One', beat: 4 }, { text: '' }, { text: 'Two', beat: 10 }, { text: 'New', beat: 20 }]);
    expect(set(sung).song).not.toHaveProperty('lyrics');
  });
  it('refuses bars that do not rise, line breaks and unknown fields', () => {
    expect(() => set(plain, { text: 'a', bar: 3 }, { text: 'b', bar: 3 })).toThrow(/rise/);
    expect(() => set(sung, { text: 'New', bar: 4 }, 'Two')).toThrow(/kept the bar/);
    expect(() => set(plain, 'a\nb')).toThrow(/line break/);
    expect(() => set(plain, { text: 'a', beat: 3 })).toThrow(/takes no/);
  });
  it('may not touch the words of a song it improves, but where all is free', () => {
    const other = set(sung, 'Mine').song;
    expect(new KeepRule(sung, 'parts', [], '').whatWasLost(other)).toMatch(/lyrics/);
    expect(new KeepRule(sung, 'free', [], '').whatWasLost(other) ?? '').not.toMatch(/lyrics/);
  });
});
