// The divider between the tracks and the instrument, and which of them show.
import { describe, expect, it } from 'vitest';
import { SPLIT } from '../../src/ui/settings';
import { dividerAt, layoutOf } from '../../src/ui/splitView';

describe('layoutOf', () => {
  it('makes room for an open clip under the tracks where they show alone, and changes nothing else', () => {
    expect([layoutOf('tracks', true), layoutOf('tracks', false)]).toEqual(['split', 'tracks']);
    expect([layoutOf('split', true), layoutOf('instrument', true)]).toEqual(['split', 'instrument']);
  });
});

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
