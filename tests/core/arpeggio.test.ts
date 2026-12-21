// The arpeggiator's rules: the order of a round, and which chord counts at each moment.
import { describe, expect, it } from 'vitest';
import { arpRound, ChordKeys } from '../../src/core/arpeggio';

describe('arpRound', () => {
  const chord = [0.5, 0, 0.25];
  it('orders the notes', () => {
    expect(arpRound(chord, 'Up', 1)).toEqual([0, 0.25, 0.5]);
    expect(arpRound(chord, 'Down', 1)).toEqual([0.5, 0.25, 0]);
    expect(arpRound(chord, 'Up-down', 1)).toEqual([0, 0.25, 0.5, 0.25]);
    expect(arpRound(chord, 'As played', 1)).toEqual(chord);
  });
  it('goes on over more octaves, in order also when a chord is wide', () => {
    expect(arpRound([0, 0.5], 'Up', 2)).toEqual([0, 0.5, 1, 1.5]);
    expect(arpRound([0, 1.5], 'Up', 2)).toEqual([0, 1, 1.5, 2.5]);
    expect(arpRound([0, 0.5], 'As played', 2)).toEqual([0, 0.5, 1, 1.5]);
  });
  it('plays a single note as it is', () => {
    expect(arpRound([1], 'Up-down', 1)).toEqual([1]);
  });
});

describe('ChordKeys', () => {
  const at = (k: ChordKeys, t: number, hold = false) => k.at(t, hold).map(n => n.key).join('');
  it('has the keys down at each moment', () => {
    const k = new ChordKeys();
    k.press('a', 0, 1); k.press('b', 1, 1.5); k.release('a', 2);
    expect([0.9, 1, 1.5, 2].map(t => at(k, t))).toEqual(['', 'a', 'ab', 'b']);
  });
  it('holds a chord until the next one begins', () => {
    const k = new ChordKeys();
    k.press('a', 0, 1); k.press('b', 1, 1); k.release('a', 2); k.release('b', 2.1);
    expect([at(k, 3), at(k, 3, true)]).toEqual(['', 'ab']);
    k.press('c', 2, 4);
    expect([at(k, 3.9, true), at(k, 4, true)]).toEqual(['ab', 'c']);
    k.release('c', 5); k.forget();
    expect(at(k, 6, true)).toBe('');
  });
});
