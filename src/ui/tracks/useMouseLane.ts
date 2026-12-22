// Which track's lane the mouse is over, for keys that work where it points, such as a paste. A finger leaves no such place behind.
import { useCallback, useEffect, useRef } from 'react';

/** Gives a function that tells the track whose lane the mouse is over now, and the mouse's screen x; undefined when it is over none. */
export function useMouseLane(): () => { trackId: string; x: number } | undefined {
  const at = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const seen = (e: PointerEvent) => { at.current = e.pointerType === 'touch' ? null : { x: e.clientX, y: e.clientY }; };
    const left = () => { at.current = null; };
    const page = document.documentElement;
    addEventListener('pointermove', seen, true);
    addEventListener('pointerdown', seen, true);
    page.addEventListener('pointerleave', left);
    return () => {
      removeEventListener('pointermove', seen, true);
      removeEventListener('pointerdown', seen, true);
      page.removeEventListener('pointerleave', left);
    };
  }, []);
  return useCallback(() => {
    const p = at.current;
    // Looked up when asked, as the timeline may have scrolled under a mouse that rests, or a dialog opened over it
    const trackId = p && document.elementFromPoint(p.x, p.y)?.closest('.tl-lane')?.closest<HTMLElement>('[data-track]')?.dataset.track;
    return p && trackId ? { trackId, x: p.x } : undefined;
  }, []);
}
