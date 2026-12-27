// Where the palette of a view goes, by the room the view itself has: beside what it adds to, or over it. The width of the window says little, as
// the assistant takes a part of it.
import { createContext, useContext, useLayoutEffect, useState, type RefObject } from 'react';
import { controlSize } from './controlSize';
import { useSettings } from './settings';

/** How wide an open palette beside its view is, and the least the view keeps for itself, in pixels: enough for the heads of the tracks beside their timelines, and a scrollbar. */
export const PALETTE_WIDTH = 250, VIEW_ROOM = 460;
/** How much of that is for the scrollbar, which has the same width whatever the size of the controls. */
const BAR = 20;

/** Whether a palette lies over its view, for a row of both of some width; 0 stands for one not measured yet. size: that of the controls (controlSize.ts). */
export const liesOver = (row: number, size = 1): boolean => row > 0 && row < (PALETTE_WIDTH + VIEW_ROOM - BAR) * size + BAR;

/** Tells a palette whether it lies over its view. */
export const PaletteOver = createContext(false);

/** Whether the palette in this row lies over the view, kept current as the row changes. */
export function useLiesOver(row: RefObject<HTMLElement>): boolean {
  const [over, setOver] = useState(false), { controlSize: chosen } = useSettings();
  useLayoutEffect(() => {
    const el = row.current!;
    // It also tells the first size, before anything is drawn
    const watch = new ResizeObserver(() => setOver(liesOver(el.clientWidth, controlSize())));
    watch.observe(el);
    return () => watch.disconnect();
  }, [row, chosen]);
  return over;
}

/**
 * Whether a palette is open, and what opens and folds it. Beside its view it is as the user left it (saved). Over the view it starts folded, so
 * that it never covers anything unasked, and opening it there does not change what is saved.
 */
export function usePaletteOpen(saved: boolean, save: (open: boolean) => void): { over: boolean; open: boolean; setOpen(open: boolean): void } {
  const over = useContext(PaletteOver);
  const [lifted, setLifted] = useState(false);
  const [was, setWas] = useState({ over, saved });
  if (was.over !== over || was.saved !== saved) {
    setWas({ over, saved });
    // Opened by something else than its strip, such as the assistant, it shows here too
    setLifted(over && was.over && saved);
  }
  return { over, open: over ? lifted : saved, setOpen: over ? setLifted : save };
}
