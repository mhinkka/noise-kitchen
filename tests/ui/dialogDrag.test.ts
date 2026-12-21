import { describe, expect, it } from 'vitest';
import { clampDialogOffset, pinnedTop } from '../../src/ui/dialogDrag';

const win = { width: 1000, height: 800 }, start = { left: 300, top: 100, width: 400 };

describe('moving a dialog', () => {
  it('follows the pointer inside the window', () => {
    expect(clampDialogOffset(start, 0, 0, 50, 30, win)).toEqual({ x: 50, y: 30 });
    expect(clampDialogOffset(start, 20, 10, 50, 30, win)).toEqual({ x: 70, y: 40 });
  });

  it('keeps its header on screen and part of it in the window', () => {
    expect(clampDialogOffset(start, 0, 0, 0, -500, win).y).toBe(-100); // top edge at the window's top
    expect(clampDialogOffset(start, 0, 0, 5000, 5000, win)).toEqual({ x: 640, y: 640 });
    expect(clampDialogOffset(start, 0, 0, -5000, 0, win).x).toBe(-640);
  });
});

describe('a dialog that changes size', () => {
  it('keeps its top where it was', () => {
    expect(pinnedTop(120, 800)).toBe(120);
  });
  it('moves up only to keep some height in the window, never above it', () => {
    expect(pinnedTop(700, 800)).toBe(544);
    expect(pinnedTop(100, 200)).toBe(0);
  });
});
