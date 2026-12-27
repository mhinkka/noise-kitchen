// Several lyrics in one song: adding, showing, naming and removing them, and what keeps them.
import { describe, expect, it } from 'vitest';
import { KeepRule } from '../../src/core/ai/keepRule';
import { editSong, type EditWorld } from '../../src/core/ai/operations';
import { describeSong } from '../../src/core/ai/songReader';
import { editedLyrics, withLyrics, type LyricLine } from '../../src/core/lyrics';
import { addLyrics, changedLyrics, lyricNames, MAX_LYRIC_SETS, removeLyrics, renameLyrics, showLyrics, shownLyrics } from '../../src/core/lyricSets';
import { rearranged } from '../../src/core/rearrange';
import { sanitizeSong, songFromPatch, type Song } from '../../src/core/song';
import { compactSong, expandSong } from '../../src/core/songShare';
import { voicePatch } from '../fixtures';

const EN: LyricLine[] = [{ text: 'One', beat: 0 }, { text: '' }, { text: 'Two', beat: 4 }], DE: LyricLine[] = [{ text: 'Eins', beat: 0 }, { text: '' }, { text: 'Zwei', beat: 4 }];
const plain = songFromPatch(voicePatch()), one: Song = { ...plain, lyrics: EN }, two = renameLyrics(showLyrics(addLyrics(one, 'German', DE), 0), 'English');

describe('several lyrics', () => {
  it('show one at a time, and keep their order', () => {
    expect([lyricNames(two), shownLyrics(two), two.lyrics]).toEqual([['English', 'German'], 0, EN]);
    const german = showLyrics(two, 1);
    expect([lyricNames(german), shownLyrics(german), german.lyrics]).toEqual([['English', 'German'], 1, DE]);
    expect(showLyrics(german, 0)).toEqual(two);
    expect([showLyrics(two, 0), showLyrics(two, 7), showLyrics(one, 0)]).toEqual([two, two, one]);
  });
  it('are named apart, up to a limit', () => {
    expect(lyricNames(addLyrics(two, ' german '))).toEqual(['English', 'German', 'german 2']);
    expect(lyricNames(renameLyrics(two, 'German'))).toEqual(['German 2', 'German']);
    expect(renameLyrics(two, ' ')).toBe(two);
    let many = one;
    for (let i = 0; i < 30; i++) many = addLyrics(many, 'x');
    expect(new Set(lyricNames(many)).size).toBe(MAX_LYRIC_SETS);
  });
  it('are removed one by one, and the last needs no name', () => {
    const left = removeLyrics(two);
    expect([left.lyrics, 'lyricSets' in left]).toEqual([DE, false]);
    expect(removeLyrics(left)).not.toHaveProperty('lyrics');
    expect(removeLyrics(showLyrics(two, 1)).lyrics).toEqual(EN);
  });
  it('stay while the ones that show are emptied', () => {
    const empty = withLyrics(two, []);
    expect([empty.lyrics, lyricNames(empty), showLyrics(empty, 1).lyrics]).toEqual([undefined, ['English', 'German'], DE]);
    expect(sanitizeSong(empty)!.lyricSets).toEqual(empty.lyricSets);
  });
  it('can be changed without being shown', () => expect(showLyrics(changedLyrics(two, 1, s => withLyrics(s, EN)), 1).lyrics).toEqual(EN));
  it('come through files and links, and are put right when broken', () => {
    for (const s of [two, showLyrics(two, 1)]) {
      expect(sanitizeSong(JSON.parse(JSON.stringify(s)))).toMatchObject({ lyrics: s.lyrics, lyricSets: s.lyricSets });
      expect(expandSong(JSON.parse(JSON.stringify(compactSong(s))))).toMatchObject({ lyrics: s.lyrics, lyricSets: s.lyricSets });
    }
    const back = (lyrics: unknown, lyricSets: unknown) => { const s = sanitizeSong({ ...plain, lyrics, lyricSets })!; return [s.lyrics?.map(l => l.text).join('/'), lyricNames(s), shownLyrics(s)]; };
    expect(back(EN, 'x')).toEqual(['One//Two', [], -1]);
    expect(back(EN, [{ name: 'A' }])).toEqual(['One//Two', [], -1]);
    expect(back(EN, [null, { name: 'A', lines: DE }])).toEqual(['One//Two', ['Lyrics', 'A'], 0]);
    expect(back(undefined, [{ name: 'A', lines: DE }])).toEqual(['Eins//Zwei', [], -1]);
    expect(back(EN, [{ name: 'A' }, { name: 'a' }])).toEqual(['One//Two', ['A', 'a 2'], 0]);
  });
  it('all go along when bars move', () => {
    const later = rearranged({ ...two, tracks: plain.tracks }, [{ empty: 8 }, { from: 0, to: 8 }]);
    expect([later.lyrics![0].beat, showLyrics(later, 1).lyrics!.map(l => l.beat)]).toEqual([8, [8, undefined, 12]]);
  });
  it('take the times when pasted as a translation, but not with other verses', () => {
    const old: LyricLine[] = [{ text: 'a', beat: 0, words: [[0, 0]] }, { text: 'b', beat: 4 }, { text: 'c', beat: 8 }, { text: '' }, { text: 'd', beat: 12 }];
    expect(editedLyrics(old, 'v\nw\nx\n\ny').map(l => [l.text, l.beat, l.words])).toEqual([['v', 0, undefined], ['w', 4, undefined], ['x', 8, undefined], ['', undefined, undefined], ['y', 12, undefined]]);
    expect(editedLyrics(old, 'v\nw\n\nx\ny').slice(0, 2).map(l => l.beat)).toEqual([undefined, undefined]);
  });
});

describe('the assistant and several lyrics', () => {
  const world: EditWorld = { instrument: () => undefined, moduleType: () => undefined, sample: () => undefined, trackPalette: ['#111111'], cablePalette: ['#abcdef'] };
  const edit = (s: Song, ...ops: Record<string, unknown>[]) => editSong(s, ops as never, world).song;
  it('adds, changes, shows and removes them by name', () => {
    const added = edit(one, { op: 'setLyrics', name: 'Finnish', lines: ['Yksi', '', 'Kaksi'] });
    expect([lyricNames(added), shownLyrics(added), showLyrics(added, 1).lyrics!.map(l => l.beat)]).toEqual([['Lyrics', 'Finnish'], 0, [0, undefined, 4]]);
    const changed = edit(two, { op: 'setLyrics', name: 'german', lines: ['Neu'] });
    expect([shownLyrics(changed), showLyrics(changed, 1).lyrics!.map(l => l.text)]).toEqual([0, ['Neu']]);
    expect(edit(two, { op: 'showLyrics', name: 'German' }).lyrics).toEqual(DE);
    expect(edit(two, { op: 'setLyrics', name: 'German', lines: [] })).toEqual(one);
    expect(() => edit(two, { op: 'showLyrics', name: 'Dutch' })).toThrow(/English, German/);
    expect(() => edit(two, { op: 'setLyrics', name: 'Dutch', lines: [] })).toThrow(/to remove/);
  });
  it('reads them all, and keeps them while it improves a song', () => {
    expect(describeSong(two)).toMatchObject({ allLyrics: [{ name: 'English', shown: true }, { name: 'German', lines: ['bar 1: Eins', '', 'bar 2: Zwei'] }] });
    expect(new KeepRule(two, 'parts', [], '').whatWasLost(changedLyrics(two, 1, s => withLyrics(s, EN)))).toMatch(/lyrics/);
  });
});
