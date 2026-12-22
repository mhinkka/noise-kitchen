// What a toolbar shows when room runs out: pinned items always, and the rest by rank.
import { describe, expect, it } from 'vitest';
import { APART, fitItems, gapsAfter, NEAR, type FitItem } from '../../src/core/toolbarFit';

const item = (id: string, rank: number, group = id, width = 100): FitItem => ({ id, rank, group, width });
const bar = [item('a', 3), item('b', 1, 'g'), item('c', 2, 'g'), item('d', 4)];
const shown = (room: number, pins: string[] = [], items = bar) => [...fitItems(items, room, new Set(pins)).shown].sort().join('');
/** The width of all four, with their gaps. */
const ALL = 400 + 2 * APART + NEAR;

describe('fitItems', () => {
  it('shows all that fit, and lets go of the lowest rank first', () => {
    expect([ALL, ALL - 1, 300, 216, 215, 100, 99].map(w => shown(w))).toEqual(['abcd', 'acd', 'ad', 'ad', 'd', 'd', '']);
  });

  it('shows pinned items before others, whatever their rank', () => {
    expect(shown(216, ['b'])).toBe('bd');
    expect(shown(100, ['b'])).toBe('b');
  });

  it('wraps only when the pinned items need more than a line, and then shows only those', () => {
    expect(fitItems(bar, 150, new Set(['b', 'c']))).toEqual({ shown: new Set(['b', 'c']), wraps: true });
    expect(fitItems(bar, 10, new Set()).wraps).toBe(false);
  });

  it('stops at the first that does not fit, so that a small rare item never outlives a wide common one', () => {
    expect(shown(130, [], [item('x', 3), item('y', 2, 'y', 200), item('z', 1, 'z', 5)])).toBe('x');
  });

  it('gives an item that shows nothing no room', () => {
    const items = [item('a', 3), item('n', 0, 'n', 0), item('b', 1)];
    expect(shown(200 + APART, [], items)).toBe('abn');
    expect(gapsAfter(items)).toEqual(new Map([['a', APART]]));
  });
});
