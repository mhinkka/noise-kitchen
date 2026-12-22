// What a toolbar shows when room runs out: pinned items always, and the rest by rank.
import { describe, expect, it } from 'vitest';
import { APART, fitItems, gapsAfter, NEAR, type FitItem } from '../../src/core/toolbarFit';

const item = (id: string, rank: number, group = id, width = 100): FitItem => ({ id, rank, group, width });
const bar = [item('a', 3), item('b', 1, 'g'), item('c', 2, 'g'), item('d', 4)];
/** The room the ⋯ button takes. */
const MORE = 40;
const shown = (room: number, pins: string[] = [], items = bar) => [...fitItems(items, room, new Set(pins), MORE).shown].sort().join('');
/** The width of all four, with their gaps. */
const ALL = 400 + 2 * APART + NEAR;

describe('fitItems', () => {
  it('shows all, without the menu, as soon as all fit', () => {
    expect(fitItems(bar, ALL, new Set(), MORE)).toEqual({ shown: new Set(['a', 'b', 'c', 'd']), wraps: false, more: false });
    expect(fitItems(bar, ALL - 1, new Set(), MORE).more).toBe(true);
  });

  it('lets go of the lowest rank first, leaving room for the button', () => {
    expect([ALL - 1, 332 + MORE, 331 + MORE, 216 + MORE, 215 + MORE, 100 + MORE, 99 + MORE].map(w => shown(w))).toEqual(['acd', 'acd', 'ad', 'ad', 'd', 'd', '']);
  });

  it('shows pinned items before others, whatever their rank', () => {
    expect(shown(216 + MORE, ['b'])).toBe('bd');
    expect(shown(100 + MORE, ['b'])).toBe('b');
  });

  it('wraps only when the pinned items need more than a line, and then shows only those', () => {
    expect(fitItems(bar, 150, new Set(['b', 'c']), MORE)).toEqual({ shown: new Set(['b', 'c']), wraps: true, more: true });
    expect(fitItems(bar, 150, new Set(['a', 'b', 'c', 'd']), MORE)).toMatchObject({ wraps: true, more: false });
    expect(fitItems(bar, 10, new Set(), MORE)).toEqual({ shown: new Set(), wraps: true, more: true });
  });

  it('stops at the first that does not fit, so that a small rare item never outlives a wide common one', () => {
    expect(shown(130 + MORE, [], [item('x', 3), item('y', 2, 'y', 200), item('z', 1, 'z', 5)])).toBe('x');
  });

  it('gives an item that shows nothing no room, and does not open a menu for it', () => {
    const items = [item('a', 3), item('n', 0, 'n', 0), item('b', 1)];
    expect(fitItems(items, 200 + APART, new Set(), MORE)).toMatchObject({ more: false });
    expect(shown(150, [], items)).toBe('an');
    expect(gapsAfter(items)).toEqual(new Map([['a', APART]]));
  });
});
