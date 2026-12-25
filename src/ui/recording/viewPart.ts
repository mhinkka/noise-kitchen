// Which part of a wide page that scrolls is in sight, in steps of a view, for what is drawn only near it: so it is drawn anew once in a view, not at each move.
import { useEffect, useState, type RefObject } from 'react';

/** How many views wide the part drawn is, and how much of a view lies before the one in sight as it moves on. */
const VIEWS = 3, BEFORE = 0.5;

/** The part to draw, in pixels from the start of the page: from x0, `wide` pixels. width: of what is in sight; zoom: anything that, once changed, moves the page. */
export function useViewPart(scroller: RefObject<HTMLElement>, width: number, zoom: number): { x0: number; wide: number } {
  const [view, setView] = useState(0);
  useEffect(() => {
    const s = scroller.current!;
    const moved = () => setView(Math.floor(s.scrollLeft / Math.max(1, s.clientWidth)));
    moved();
    s.addEventListener('scroll', moved, { passive: true });
    return () => s.removeEventListener('scroll', moved);
  }, [scroller, width, zoom]);
  return { x0: Math.max(0, Math.round((view - BEFORE) * width)), wide: width * VIEWS };
}
