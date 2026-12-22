// Keeps a tooltip on the page in its place (the rules are in tipPlace.ts): when it opens, when it changes its size, and when the pointer
// comes to where it is.
import { useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react';
import { overlaps, placeTip, pointerBox, type Box, type TipPlace } from './tipPlace';

/** Knows where the pointer is, for as long as it is watched. */
export class PointerSpot {
  #box: Box | null = null;

  /** What the pointer covers, or null before it was ever on the page. */
  get box() { return this.#box; }

  /** Follows the pointer. Returns what stops it. */
  watch(): () => void {
    const seen = (e: PointerEvent) => { this.#box = pointerBox(e.clientX, e.clientY, e.pointerType === 'touch'); };
    const events = ['pointermove', 'pointerover', 'pointerdown'] as const;
    for (const name of events) addEventListener(name, seen, true);
    return () => { for (const name of events) removeEventListener(name, seen, true); };
  }
}

/** A tooltip to place: where its control is, the side it asks for, and whether the pointer may go onto it, to use it. */
export interface Placeable { r: Box; side?: string; usable?: boolean }

const HIDDEN: CSSProperties = { visibility: 'hidden', left: 0, top: 0 };

/** The style that puts a tooltip in its place, hidden until that is known. tip: must stay the same object while the same tooltip is open. */
export function useTipPlace(tip: Placeable | null, box: RefObject<HTMLElement>, pointer: PointerSpot): CSSProperties {
  /** The place, and the tooltip it was found for: that of another is of no use. */
  const [found, setFound] = useState<{ tip: Placeable; at: TipPlace } | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!tip || !el) return;
    const place = () => {
      // Its whole height, though it may be cut now for want of room
      const size = { width: el.offsetWidth, height: el.scrollHeight + el.offsetHeight - el.clientHeight };
      const at = placeTip({ control: tip.r, size, window: { width: innerWidth, height: innerHeight }, pointer: pointer.box, side: tip.side });
      setFound(f => (f?.tip === tip && f.at.x === at.x && f.at.y === at.y && f.at.maxHeight === at.maxHeight ? f : { tip, at }));
    };
    const moved = () => { if (!tip.usable && pointer.box && overlaps(el.getBoundingClientRect(), pointer.box)) place(); };
    place();
    const sizes = new ResizeObserver(place);
    sizes.observe(el);
    addEventListener('pointermove', moved);
    return () => { sizes.disconnect(); removeEventListener('pointermove', moved); };
  }, [tip, box, pointer]);
  if (!found || found.tip !== tip) return HIDDEN;
  const { x, y, maxHeight } = found.at;
  return { left: x, top: y, ...(maxHeight ? { maxHeight } : {}) };
}
