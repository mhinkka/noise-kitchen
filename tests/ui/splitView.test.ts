// The divider between the tracks and the instrument.
import { describe, expect, it } from 'vitest';
import { SPLIT } from '../../src/ui/settings';
import { dividerAt } from '../../src/ui/splitView';

describe('dividerAt', () => {
  it('moves with the pointer, as a share of the height', () => {
    expect(dividerAt(0.3, 100, 500)).toBeCloseTo(0.5);
    expect(dividerAt(0.5, -100, 500)).toBeCloseTo(0.3);
  });

  it('leaves some of both views showing', () => {
    expect([dividerAt(0.3, -9999, 500), dividerAt(0.3, 9999, 500)]).toEqual([SPLIT.min, SPLIT.max]);
  });

  it('stays put in a view with no height', () => {
    expect(dividerAt(0.3, 50, 0)).toBe(0.3);
  });
});
