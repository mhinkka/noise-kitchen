// Where tooltips go: whole on the page where they can be, and never over the pointer.
import { describe, expect, it } from 'vitest';
import { overlaps, placeTip, pointerBox, type Box, type TipSpot } from '../../src/ui/tipPlace';

const win = { width: 1000, height: 800 };
const box = (left: number, top: number, width: number, height: number): Box => ({ left, top, right: left + width, bottom: top + height });
const place = (control: Box, size: TipSpot['size'], more: Partial<TipSpot> = {}) => placeTip({ control, size, window: win, ...more });

describe('placeTip', () => {
  it('goes below the control, clear of the arrow that hangs from the pointer’s point', () => {
    expect(place(box(400, 100, 100, 30), { width: 200, height: 100 })).toEqual({ x: 350, y: 138 });
    expect(place(box(400, 100, 100, 30), { width: 200, height: 100 }, { pointer: pointerBox(450, 128, false) })).toEqual({ x: 350, y: 150 });
  });
  it('goes above where there is no room below, and beside where there is neither', () => {
    expect(place(box(400, 700, 100, 30), { width: 200, height: 100 })).toEqual({ x: 350, y: 592 });
    expect(place(box(400, 400, 100, 30), { width: 200, height: 500 })).toEqual({ x: 508, y: 292 });
    expect(place(box(850, 400, 100, 30), { width: 200, height: 500 })).toEqual({ x: 642, y: 292 });
  });
  it('goes to the side asked for, else the other, else below', () => {
    expect(place(box(100, 100, 100, 30), { width: 200, height: 100 }, { side: 'right' })).toEqual({ x: 208, y: 100 });
    expect(place(box(850, 100, 100, 30), { width: 200, height: 100 }, { side: 'right' })).toEqual({ x: 642, y: 100 });
    expect(place(box(100, 100, 800, 30), { width: 200, height: 100 }, { side: 'right' })).toEqual({ x: 400, y: 138 });
  });
  it('goes by the pointer over a control as large as the window', () => {
    expect(place(box(0, 0, 1000, 800), { width: 200, height: 300 }, { pointer: pointerBox(500, 700, false) })).toEqual({ x: 402, y: 390 });
  });
  it('is cut to the larger part of the window where all of it fits nowhere', () => {
    const phone = { width: 375, height: 700 };
    expect(place(box(10, 400, 355, 40), { width: 350, height: 600 }, { window: phone, pointer: pointerBox(100, 420, true) })).toEqual({ x: 12.5, y: 8, maxHeight: 388 });
    expect(place(box(10, 200, 355, 40), { width: 350, height: 600 }, { window: phone, pointer: pointerBox(100, 220, true) })).toEqual({ x: 12.5, y: 244, maxHeight: 448 });
  });
  it('never covers the pointer, and stays in the window, wherever both are', () => {
    for (const window of [win, { width: 375, height: 700 }]) for (const height of [60, 300, 500, 690]) for (const side of [undefined, 'right', 'left'])
      for (let px = 5; px < window.width; px += 37) for (let py = 5; py < window.height; py += 31) {
        const pointer = pointerBox(px, py, false), at = place(box(px - 5, py - 5, 120, 28), { width: 300, height }, { window, pointer, side });
        const shown = box(at.x, at.y, 300, Math.min(height, at.maxHeight ?? height));
        if (overlaps(shown, pointer) || shown.left < 0 || shown.top < 0 || shown.right > window.width || shown.bottom > window.height) throw new Error(JSON.stringify({ window, height, side, px, py, at }));
      }
  });
});
