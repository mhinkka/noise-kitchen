// The General MIDI programs: their numbers and names, and finding an instrument by them.
import { describe, expect, it } from 'vitest';
import { GM_FAMILIES, gmFamily, gmLabel, gmMatches, gmName, gmNumber, gmOrder, tidyGm } from '../../src/core/generalMidi';

describe('General MIDI programs', () => {
  it('are 128, in 16 families of 8, each with a name of its own', () => {
    expect(GM_FAMILIES.map(f => f.programs.length)).toEqual(Array(16).fill(8));
    expect(new Set(GM_FAMILIES.flatMap(f => f.programs)).size).toBe(128);
  });

  it('are counted from 1, as in the standard’s own list', () => {
    expect([1, 25, 41, 57, 74, 128].map(gmName)).toEqual(['Acoustic Grand Piano', 'Acoustic Guitar (nylon)', 'Violin', 'Trumpet', 'Flute', 'Gunshot']);
    expect([8, 9, 41, 128].map(gmFamily)).toEqual(['Piano', 'Chromatic percussion', 'Strings', 'Sound effects']);
    expect([gmNumber(0, 0), gmNumber(5, 0), gmNumber(15, 7)]).toEqual([1, 41, 128]);
  });

  it('are shown with their number, and the drum kit, which has none, without', () => {
    expect([gmLabel(41), gmLabel('drums')]).toEqual(['General MIDI 41 · Violin', 'General MIDI · Drum kit']);
    expect(gmOrder('drums')).toBeGreaterThan(gmOrder(128));
  });

  it('are kept only when they exist', () => {
    expect([1, 128, 'drums'].map(tidyGm)).toEqual([1, 128, 'drums']);
    expect([0, 129, 1.5, NaN, '41', null, undefined, {}].map(tidyGm)).toEqual(Array(8).fill(undefined));
  });

  it('are found by a part of the name, or by the whole number', () => {
    expect(['41', 'viol', 'GM 41', 'gm41', 'General MIDI violin'].map(q => gmMatches(41, q))).toEqual(Array(5).fill(true));
    expect(['4', '1', 'viola', 'cello'].map(q => gmMatches(41, q))).toEqual(Array(4).fill(false));
    expect([gmMatches('drums', 'drum'), gmMatches('drums', '41'), gmMatches(undefined, '41')]).toEqual([true, false, false]);
  });
});
