// A palette lies over its view where there is no room for both, and beside it never squeezes the heads of the tracks off their timelines.
import { expect, it } from 'vitest';
import { liesOver, PALETTE_WIDTH } from '../../src/ui/paletteRoom';
import { headLayout } from '../../src/ui/tracks/headLayout';

/** The widest a scrollbar is in the browsers, which the tracks do not count as theirs. */
const SCROLLBAR = 17;

it('lies over a small view, but not over one not measured yet', () => {
  expect([0, 375, 709, 710, 1400].map(w => liesOver(w))).toEqual([false, true, true, false, false]);
});

it('leaves room for the heads beside the timelines at every width where it stands beside the view', () => {
  for (const size of [0.6, 1, 1.3]) for (let row = 300; row < 1600; row++) if (!liesOver(row, size)) expect(headLayout(row - PALETTE_WIDTH * size - SCROLLBAR, size).kind, `${row} at ${size}`).not.toBe('above');
});
