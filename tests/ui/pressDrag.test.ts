// Scrolling the timeline while something is dragged near its edges.
import { describe, expect, it } from 'vitest';
import { edgeScroll } from '../../src/ui/tracks/pressDrag';

describe('edgeScroll', () => {
  it('scrolls only near the edges, towards them, faster further out, up to a limit', () => {
    expect(edgeScroll(500, 100, 900)).toBe(0);
    expect(edgeScroll(890, 100, 900)).toBeGreaterThan(0);
    expect(edgeScroll(110, 100, 900)).toBeLessThan(0);
    expect(edgeScroll(895, 100, 900)).toBeGreaterThan(edgeScroll(880, 100, 900));
    expect([edgeScroll(9999, 100, 900), edgeScroll(-9999, 100, 900)]).toEqual([18, -18]);
  });
});
