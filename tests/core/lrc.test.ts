// LRC files: what is read of them, and that what is written can be read back.
import { describe, expect, it } from 'vitest';
import { readLrc, writeLrc } from '../../src/core/lrc';
import type { LyricLine } from '../../src/core/lyrics';
import { songFromPatch, type Song } from '../../src/core/song';

/** At 60 BPM a beat is a second. */
const songOf = (more: Partial<Song> = {}): Song => ({ ...songFromPatch({ modules: [], cables: [] }), bpm: 60, ...more });
const read = (text: string, more?: Partial<Song>) => readLrc(text, songOf(more));
const said = (all: readonly LyricLine[]) => all.map(l => `${l.beat ?? '-'} ${l.text}`.trimEnd());

describe('reading an LRC file', () => {
  it('takes times with hundredths, thousandths, a colon or none, and long songs', () =>
    expect(said(read('[00:01.50]One\r\n[00:02.125] Two\n[0:03]Three\n[00:04:25]Four\n[75:00.00]Five').lines)).toEqual(['1.5 One', '2.125 Two', '3 Three', '4.25 Four', '4500 Five']));
  it('puts a line with several times at each, in order', () =>
    expect(said(read('[00:01.00][00:05.00]Refrain\n[00:03.00]Verse').lines)).toEqual(['1 Refrain', '3 Verse', '5 Refrain']));
  it('reads what it says of itself, and moves the words sooner by its offset', () => {
    const file = read('\uFEFF[ti: My song ]\n[ar:Somebody]\n[offset:+500]\n[00:00.20]A\n[00:02.00]<00:02.00>B <00:03.00>c');
    expect(file.title).toBe('My song');
    expect(file.lines).toEqual([{ text: 'A', beat: 0 }, { text: 'B c', beat: 1.5, words: [[0, 0], [2, 1]] }]);
  });
  it('keeps lines without a time where they stand, and empty ones with a time as rests', () => {
    expect(said(read('Before\n[00:01.00]One\n\nBetween\n[00:03.00]\n[00:04.00]Two\n\n').lines)).toEqual(['- Before', '1 One', '-', '- Between', '3', '4 Two']);
    expect(read('Just\nwords\n')).toEqual({ lines: [{ text: 'Just' }, { text: 'words' }], timed: false });
    expect(read('[Chorus]\nLa').lines.map(l => l.text)).toEqual(['[Chorus]', 'La']);
  });
  it('reads words with times, with spaces on either side or both, and lines without a time of their own', () => {
    expect(read('[00:01.00] <00:01.00> Hel<00:01.50>lo <00:02.00> there').lines).toEqual([{ text: 'Hello there', beat: 1, words: [[0, 0], [3, 0.5], [6, 1]] }]);
    expect(read('<00:02.00>Go <00:03.00>on').lines).toEqual([{ text: 'Go on', beat: 2, words: [[0, 0], [3, 1]] }]);
  });
  it('gives lines at one time an order, and counts by the tempo where they are', () => {
    const { lines } = read('[00:01.00]One\n[00:01.00]Two', { bpm: 120 });
    expect(lines[0].beat).toBe(2);
    expect(lines[1].beat).toBeGreaterThan(2);
    expect(said(read('[00:06.00]Late', { tempos: [{ beat: 4, bpm: 120 }] }).lines)).toEqual(['8 Late']);
  });
});

describe('writing one', () => {
  it('comes back the same, with a tempo that changes and swing', () => {
    const lyrics: LyricLine[] = [{ text: 'Not placed' }, { text: 'One two', beat: 1.5, words: [[0, 0], [4, 0.5]] }, { text: '' }, { text: 'Three', beat: 6 }, { text: '', beat: 9 }];
    const s = songOf({ name: 'A song', bpm: 100, tempos: [{ beat: 5, bpm: 137 }], swing: { unit: 0.5, share: 0.62 }, lyrics }), text = writeLrc(s), back = readLrc(text, s);
    expect(text.split('\n')[0]).toBe('[ti:A song]');
    expect(back.lines.map(l => l.text)).toEqual(lyrics.map(l => l.text));
    back.lines.forEach((l, i) => { if (lyrics[i].beat === undefined) expect(l.beat).toBeUndefined(); else expect(l.beat).toBeCloseTo(lyrics[i].beat, 1); });
    expect(back.lines[1].words?.[1][1]).toBeCloseTo(0.5, 1);
  });
  it('never gives two lines one time, nor sixty seconds to a minute', () => {
    const text = writeLrc(songOf({ lyrics: [{ text: 'a', beat: 59.999 }, { text: 'b', beat: 60.0001 }] }));
    expect(text).toContain('[01:00.00]a\n[01:00.01]b');
  });
});
