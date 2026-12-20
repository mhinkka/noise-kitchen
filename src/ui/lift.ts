// Draws what is being dragged at the pointer, lifted out of its place, which stays empty to show where it will
// land. Shared by the modules of the rack and the tracks.
import { useLayoutEffect, useRef } from 'react';

/** Where a dragged thing is held: the pointer, and the grab point on the thing, in screen pixels. */
export interface Lift { x: number; y: number; gx: number; gy: number }

/**
 * Gives the ref for the element that can be dragged, and moves it from its place in the layout to the pointer
 * while there is a lift. Runs before anything is measured in an effect, so that the cables of a module follow it.
 */
export function useLift<E extends HTMLElement>(lift: Lift | null) {
  const el = useRef<E>(null);
  useLayoutEffect(() => {
    const s = el.current;
    if (!s) return;
    s.style.transform = '';
    if (!lift) return;
    const r = s.getBoundingClientRect(), z = r.width / s.offsetWidth || 1; // the rack's zoom
    s.style.transform = `translate(${(lift.x - lift.gx - r.left) / z}px, ${(lift.y - lift.gy - r.top) / z}px)`;
  }, [lift]);
  return el;
}
