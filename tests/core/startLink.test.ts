import { describe, expect, it } from 'vitest';
import { readStartLink, withoutStartLink } from '../../src/core/startLink';

describe('readStartLink', () => {
  it('reads the song and the switches', () => {
    expect(readStartLink('?song=Canon%20in%20D&present&play')).toEqual({ song: 'Canon in D', present: true, play: true });
    expect(readStartLink('?song=Slow+bells')).toEqual({ song: 'Slow bells', present: false, play: false });
    expect(readStartLink('?song=X&mine')).toEqual({ song: 'X', mine: true, present: false, play: false });
    expect(readStartLink('?play=1')).toEqual({ present: false, play: true });
  });
  it('takes a no for a no', () => {
    expect(readStartLink('?song=X&present=0&play=false')).toEqual({ song: 'X', present: false, play: false });
  });
  it('is null where nothing is asked', () => {
    for (const s of ['', '?', '?x=1', '?song=', '?song=%20&play=off', '?mine']) expect(readStartLink(s)).toBeNull();
  });
});

describe('withoutStartLink', () => {
  it('leaves only the rest', () => {
    expect(withoutStartLink('?song=A&mine&present&play=1')).toBe('');
    expect(withoutStartLink('?x=1&song=A%26B&y=a%20b&play')).toBe('?x=1&y=a%20b');
    expect(withoutStartLink('?songs=2')).toBe('?songs=2');
  });
});
