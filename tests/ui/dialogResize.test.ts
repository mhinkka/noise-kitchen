import { describe, expect, it } from 'vitest';
import { resizeBox } from '../../src/ui/dialogResize';

const win = { width: 1000, height: 800 }, start = { left: 200, top: 100, width: 500, height: 400 }, min = { w: 360, h: 320 };

describe('resizing a dialog', () => {
  it('follows the pointer', () => {
    expect(resizeBox(start, 60, -30, min, win)).toEqual({ w: 560, h: 370 });
  });

  it('stops at its smallest size and at the window edge', () => {
    expect(resizeBox(start, -1000, -1000, min, win)).toEqual({ w: 360, h: 320 });
    expect(resizeBox(start, 1000, 1000, min, win)).toEqual({ w: 792, h: 692 });
  });

  it('keeps its smallest size in a window too small for it', () => {
    expect(resizeBox({ left: 0, top: 0, width: 300, height: 200 }, 0, 0, min, { width: 300, height: 200 })).toEqual({ w: 360, h: 320 });
  });
});
