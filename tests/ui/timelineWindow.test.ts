import { describe, expect, it, vi } from 'vitest';
import { shareOf } from '../../src/core/timeline';
import { TimelineWindow } from '../../src/ui/tracks/timelineWindow';

describe('the part of the song on screen', () => {
  it('is told only when it changes', () => {
    const w = new TimelineWindow(), told = vi.fn();
    w.subscribe(told);
    w.set(null); w.set({ from: 0, to: 8 }); w.set({ from: 0, to: 8 }); w.set({ from: 4, to: 12 }); w.set(null);
    expect(told).toHaveBeenCalledTimes(3);
    expect(w.now).toBeNull();
  });

  it('moves to have a beat in its middle, not before the start, and only while it is there', () => {
    const w = new TimelineWindow(), scroll = vi.fn();
    w.movedBy(scroll);
    w.centre(40);
    w.set({ from: 0, to: 16 });
    w.centre(40); w.centre(3);
    w.movedBy(null);
    w.centre(20);
    expect(scroll.mock.calls).toEqual([[32], [0]]);
  });

  it('is a share of the song, within its ends', () => {
    expect(shareOf({ from: 16, to: 32 }, 64)).toEqual([0.25, 0.5]);
    expect(shareOf({ from: 0, to: 100 }, 64)).toEqual([0, 1]);
    expect(shareOf({ from: 80, to: 100 }, 64)).toEqual([1, 1]);
    expect(shareOf({ from: 0, to: 8 }, 0)).toEqual([0, 0]);
  });
});
