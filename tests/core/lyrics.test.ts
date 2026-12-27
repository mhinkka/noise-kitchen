// Lyrics: what is kept of them, what editing the text does to their places, tapping, and what is sung at a moment.
import { describe, expect, it } from 'vitest';
import { addLyric, clearPlaces, editedLyrics, gapAt, lyricsAt, lyricsText, MAX_LYRIC_LINES, MAX_LYRIC_TEXT, moveLyric, nextSung, placedLines, placeLine, placeRest, restAt, restDone, rewordLyric, sanitizeLyrics, shiftLines, takeBack, unplaceLyric, withLyrics, type LyricLine } from '../../src/core/lyrics';
import { copySection, deleteSection, moveSection, placedSections } from '../../src/core/sections';
import { rearranged } from '../../src/core/rearrange';
import { compactSong, expandSong } from '../../src/core/songShare';
import { sanitizeSong, songFromPatch, type Song } from '../../src/core/song';

/** Lines from "beat text", or "- text" without a place. */
const lines = (...all: string[]): LyricLine[] => all.map(x => { const [, beat, text] = /^(\S+) ?(.*)$/.exec(x)!; return beat === '-' ? { text } : { text, beat: +beat }; });
const said = (all: readonly LyricLine[]) => all.map(l => `${l.beat ?? '-'} ${l.text}`.trimEnd());
const songOf = (more: Partial<Song>): Song => ({ ...songFromPatch({ modules: [], cables: [] }), bpm: 120, ...more });

describe('lyrics read back', () => {
  it('keep text and places that make sense, and the text of those that do not', () => {
    const back = sanitizeLyrics([{ text: 'a', beat: 4 }, { text: 'b', beat: 4 }, null, { beat: 5 }, { text: '' }, { text: 'c\nd', beat: 3 }, { text: 'e', beat: 'x' }, { text: 'f', beat: 9, more: 1 }]);
    expect(back).toEqual([{ text: 'a', beat: 4 }, { text: 'b' }, { text: '' }, { text: 'c d' }, { text: 'e' }, { text: 'f', beat: 9 }]);
    expect(sanitizeLyrics([{ text: ' ' }, { text: '', beat: 2 }])).toEqual([]);
    expect(sanitizeLyrics('la')).toEqual([]);
    const many = sanitizeLyrics(Array.from({ length: 2000 }, () => ({ text: 'x'.repeat(900) })));
    expect([many.length, many[0].text.length]).toEqual([MAX_LYRIC_LINES, MAX_LYRIC_TEXT]);
  });
  it('come through a file and a link', () => {
    const s = songOf({ lyrics: lines('0.5 One', '- ', '7.25 Two', '9 ', '- Three') });
    expect(sanitizeSong(JSON.parse(JSON.stringify(s)))!.lyrics).toEqual(s.lyrics);
    expect(expandSong(JSON.parse(JSON.stringify(compactSong(s))))!.lyrics).toEqual(s.lyrics);
    expect('lyrics' in withLyrics(s, [])).toBe(false);
  });
});

describe('editing the text', () => {
  const old = lines('0 One', '4 Two', '- ', '8 Three', '12 Two');
  it.each([
    ['the same', 'One\nTwo\n\nThree\nTwo', ['0 One', '4 Two', '-', '8 Three', '12 Two']],
    ['a word changed', 'One\nTwo\n\nThree more\nTwo', ['0 One', '4 Two', '-', '8 Three more', '12 Two']],
    ['a line put in', 'One\nNew\nTwo\n\nThree\nTwo', ['0 One', '- New', '4 Two', '-', '8 Three', '12 Two']],
    ['a line taken out', 'One\n\nThree\nTwo', ['0 One', '-', '8 Three', '12 Two']],
    ['a line cut in two', 'O\nne\nTwo\n\nThree\nTwo', ['0 O', '- ne', '4 Two', '-', '8 Three', '12 Two']],
    ['an ending line break', 'One\nTwo\n\nThree\nTwo\n', ['0 One', '4 Two', '-', '8 Three', '12 Two', '-']],
    ['other words', 'A\nB\nC\nD\nE', ['- A', '- B', '- C', '- D', '- E']],
  ])('keeps the places of what stays: %s', (_, text, now) => {
    const next = editedLyrics(old, text);
    expect(said(next)).toEqual(now);
    expect(lyricsText(next)).toBe(text);
  });
  it('takes line breaks of any kind', () => expect(editedLyrics([], 'a\r\nb\rc').map(l => l.text)).toEqual(['a', 'b', 'c']));
});

describe('placing lines', () => {
  it('goes from line to line, past the space between verses', () => {
    let all = lines('- One', '- ', '- Two');
    all = placeLine(all, nextSung(all, 0), 2).lines;
    all = placeLine(all, nextSung(all, 1), 6).lines;
    expect(said(all)).toEqual(['2 One', '-', '6 Two']);
    expect(nextSung(all, 3)).toBe(3);
  });
  it('takes the places away that would be out of order, and counts the words among them', () =>
    expect(placeLine(lines('5 One', '6 ', '- Two', '7 Three', '9 Four'), 2, 5)).toEqual({ lines: lines('- One', '- ', '5 Two', '7 Three', '9 Four'), lost: 1 }));
  it('puts a rest in the space before the line that waits, or makes one', () => {
    expect(placeRest(lines('1 One', '- ', '- ', '- Two'), 3, 4)).toEqual({ lines: lines('1 One', '4 ', '- ', '- Two'), at: 3, lost: 0 });
    expect(placeRest(lines('1 One', '- Two'), 1, 4)).toEqual({ lines: lines('1 One', '4 ', '- Two'), at: 2, lost: 0 });
    expect(said(placeRest(lines('1 One'), 1, 4).lines)).toEqual(['1 One', '4']);
  });
  it('takes the last one back', () => {
    expect(takeBack(lines('1 One', '3 ', '- Two'), 2)).toEqual({ lines: lines('1 One', '- ', '- Two'), at: 2, beat: 3 });
    expect(takeBack(lines('1 One', '- ', '- Two'), 2)).toEqual({ lines: lines('- One', '- ', '- Two'), at: 0, beat: 1 });
    expect(takeBack(lines('- One'), 0)).toBeUndefined();
  });
  it('moves all by some time, over tempo changes, but none before the song', () => {
    const tempo = { bpm: 120, tempos: [{ beat: 4, bpm: 60 }] }, all = lines('1 One', '- ', '3.9 Two', '6 Three');
    expect(said(shiftLines(all, tempo, 0.1))).toEqual(['1.2 One', '-', '4.05 Two', '6.1 Three']);
    expect(said(shiftLines(all, tempo, -9))).toEqual(['0 One', '-', '2.9 Two', '5.5 Three']);
    expect(said(clearPlaces(all))).toEqual(['- One', '-', '- Two', '- Three']);
  });
});

describe('what is sung at a moment', () => {
  // Two beats to a second
  const tempo = { bpm: 120 }, placed = placedLines(lines('12 One', '16 Two', '- lost', '20 ', '40 Three', '44 ', '48 Four'));
  it.each([
    [0, null, 6], [11, null, 1], [12, 0, null], [15.9, 0, null], [16, 1, null], [20, 3, 10], [39.5, 3, 1], [40, 4, null], [45, 5, 2], [99, 6, null],
  ])('beat %s', (beat, line, wait) => expect(lyricsAt(placed, tempo, beat)).toEqual({ line, wait, lit: null }));
  it('tells how much of a rest is over, by the clock', () => {
    const rest = restAt(placed, tempo, 30)!;
    expect([rest, restDone(tempo, rest, 30), restDone({ bpm: 120, tempos: [{ beat: 30, bpm: 60 }] }, rest, 30)]).toEqual([{ from: 20, to: 40 }, 0.5, 1 / 3]);
    expect([restAt(placed, tempo, 6), restAt(placed, tempo, 13), restAt(placed, tempo, 60)]).toEqual([{ from: 0, to: 12 }, null, null]);
    expect(restAt(placedLines(lines('0 One', '2 ', '3.9 Two')), tempo, 3)).toBeNull(); // too short to count
  });
  it('waits for nothing past the end of the loop', () => expect(lyricsAt(placed, tempo, 21, 32).wait).toBeNull());
  it('counts the swing', () => {
    const [p] = placedLines(lines('0.5 One'), { unit: 0.5, share: 0.6 });
    expect(p.at).toBeCloseTo(0.6);
  });
});

describe('lyrics when the song is rearranged', () => {
  const s = songOf({ sections: [{ name: 'Verse', length: 8 }, { name: 'Chorus', length: 8 }, { name: 'Outro', length: 8 }], lyrics: lines('1 V1', '5 V2', '- ', '8 C1', '12 C2', '- also', '- ', '17 O1') });
  const words = (x: Song) => said(x.lyrics ?? []);
  it('go along with the section they are in, and back', () => {
    const now = moveSection(s, 1, 0);
    expect(words(now)).toEqual(['0 C1', '4 C2', '- also', '-', '9 V1', '13 V2', '-', '17 O1']);
    expect(words(moveSection(now, 0, 2))).toEqual(words(s));
  });
  it('come twice with a copy, but not the words nobody placed', () =>
    expect(words(copySection(s, 1, 2))).toEqual(['1 V1', '5 V2', '-', '8 C1', '12 C2', '- also', '-', '16 C1', '20 C2', '-', '25 O1']));
  it('go with their bars, but words without a place stay', () => {
    expect(words(deleteSection(s, 1))).toEqual(['1 V1', '5 V2', '-', '- also', '9 O1']);
    expect(words(rearranged(songOf({ lyrics: lines('1 One', '- Two', '- Three') }), [{ from: 4, to: Infinity }]))).toEqual(['- Two', '- Three']);
    expect(rearranged(songOf({ lyrics: lines('1 One') }), [{ from: 4, to: Infinity }]).lyrics).toBeUndefined();
  });
  it('are sung in every section as before', () => {
    const was = placedLines(s.lyrics!), order = [2, 0, 1], parts = placedSections(s), now = placedLines(moveSection(s, 2, 0).lyrics!), text = (x: Song, i: number | null) => (i === null ? null : x.lyrics![i].text);
    const next = moveSection(s, 2, 0);
    let at = 0;
    for (const i of order) {
      const { start, end } = parts[i];
      // From the first line in it on: what came before it is what the part before left
      for (let beat = start + 1; beat < end; beat += 0.5) expect(text(next, lyricsAt(now, s, at + beat - start).line)).toBe(text(s, lyricsAt(was, s, beat).line));
      at += end - start;
    }
  });
});

describe('words with times', () => {
  const words = [[0, 0], [4, 1], [8, 2.5]] as const, line = { text: 'One two three', beat: 4, words };
  it('are kept where they make sense, and come through a file and a link', () => {
    expect(sanitizeLyrics([{ ...line, words: [[0, 0], [4, 1], [3, 2], [8, 0.5], [9, 3], [99, 4], 'x', [10]] }])).toEqual([{ ...line, words: [[0, 0], [4, 1], [9, 3]] }]);
    const s = songOf({ lyrics: [line] });
    expect(sanitizeSong(JSON.parse(JSON.stringify(s)))!.lyrics).toEqual([line]);
    expect(expandSong(JSON.parse(JSON.stringify(compactSong(s))))!.lyrics).toEqual([line]);
  });
  it('stay with a line that stays, and go from one that is reworded', () => {
    expect(editedLyrics([line], 'New\nOne two three')).toEqual([{ text: 'New' }, line]);
    expect(editedLyrics([line], 'One two four')).toEqual([{ text: 'One two four', beat: 4 }]);
  });
  it('light up one after another', () => {
    const placed = placedLines([line, { text: 'Next', beat: 8 }], undefined), lit = (beat: number) => lyricsAt(placed, songOf({}), beat, 99).lit;
    expect([3, 4, 4.9, 5, 6.5, 8].map(lit)).toEqual([null, 4, 4, 8, 13, null]);
  });
});

describe('the row over the tracks', () => {
  const s = songOf({ lyrics: lines('4 One', '- ', '- Two', '8 Three') });
  it('moves a line, but not past those beside it', () => {
    expect(said(moveLyric(s, 4, 6).lyrics!)).toEqual(['6 One', '-', '- Two', '8 Three']);
    expect(moveLyric(s, 4, 20).lyrics![0].beat).toBeLessThan(8);
    expect(moveLyric(s, 8, 0).lyrics![3].beat).toBeGreaterThan(4);
    expect(moveLyric(s, 5, 6)).toBe(s);
  });
  it('adds, rewords and unplaces lines where they are', () => {
    expect(gapAt(s.lyrics!, 6)).toEqual({ from: 1, to: 3 });
    expect(said(addLyric(s, 6, 'New').lyrics!)).toEqual(['4 One', '6 New', '-', '- Two', '8 Three']);
    expect(said(rewordLyric(s, 4, 'Uno').lyrics!)[0]).toBe('4 Uno');
    expect(said(unplaceLyric(s, 4).lyrics!)[0]).toBe('- One');
    expect(said(unplaceLyric(addLyric(s, 6, ''), 6).lyrics!)).toEqual(said(s.lyrics!));
  });
});
