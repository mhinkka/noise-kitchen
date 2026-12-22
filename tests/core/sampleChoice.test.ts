// The samples offered for a track: their groups, their order, and what typing finds.
import { describe, expect, it } from 'vitest';
import { sampleGroups } from '../../src/core/sampleChoice';

const s = (id: string, name: string, builtin = false) => ({ id, name, builtin });
const ALL = [s('builtin:drums', 'Drum loop', true), s('a', 'Recording 10'), s('b', 'recording 2'), s('c', 'Funk drums'), s('d', 'Voice')];
const names = (inSong: string[], query?: string) => sampleGroups(ALL, inSong, query).map(g => [g.title, ...g.samples.map(x => x.name)]);

describe('the samples offered for a track', () => {
  it('begin with those of the song, each group by name with numbers in order', () => {
    expect(names(['d'])).toEqual([['In this song', 'Voice'], ['Loaded and recorded', 'Funk drums', 'recording 2', 'Recording 10'], ['Built in', 'Drum loop']]);
    expect(names(['builtin:drums', 'gone'])[0]).toEqual(['In this song', 'Drum loop']);
  });
  it('are found by every word typed, in any order', () => {
    expect(names([], 'DRUM')).toEqual([['Loaded and recorded', 'Funk drums'], ['Built in', 'Drum loop']]);
    expect(names([], ' drums fu ')).toEqual([['Loaded and recorded', 'Funk drums']]);
    expect(names([], 'flute')).toEqual([]);
  });
});
