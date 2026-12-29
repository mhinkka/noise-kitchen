import { describe, expect, it } from 'vitest';
import { besideInRow, firstUnder, headingOver, nextRow } from '../../src/core/menuSteps';

/** An entry, a row of three colours, and two entries more. */
const MENU = [10, 40, 41, 40, 70, 100];

describe('the arrow keys in a menu', () => {
  it('go from row to row, and round', () => {
    expect(nextRow(MENU, 0, 1)).toBe(1);
    expect(nextRow(MENU, 1, 1)).toBe(4);
    expect(nextRow(MENU, 5, 1)).toBe(0);
    expect(nextRow(MENU, 0, -1)).toBe(5);
    expect(nextRow(MENU, 3, -1)).toBe(0);
  });
  it('begin at an end while nothing has the keyboard, and stay where there is nowhere to go', () => {
    expect([nextRow(MENU, -1, 1), nextRow(MENU, -1, -1)]).toEqual([0, 5]);
    expect([nextRow([], -1, 1), nextRow([10], 0, 1)]).toEqual([-1, 0]);
  });
  it('go along a row, and no further', () => {
    expect([besideInRow(MENU, 1, 1), besideInRow(MENU, 3, 1), besideInRow(MENU, 1, -1), besideInRow(MENU, 4, 1)]).toEqual([2, -1, -1, -1]);
  });
});

describe('left and right in a list that folds', () => {
  /** A heading with two entries, a folded one, and one with a category that has an entry. */
  const DEPTHS = [0, 1, 1, 0, 0, 1, 2];
  it('go to the first entry under a heading, and back to it', () => {
    expect([0, 3, 4, 5, 6].map(i => firstUnder(DEPTHS, i))).toEqual([1, -1, 5, 6, -1]);
    expect([0, 1, 2, 3, 5, 6].map(i => headingOver(DEPTHS, i))).toEqual([-1, 0, 0, -1, 4, 5]);
  });
});
