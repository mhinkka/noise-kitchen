// A button that does something else when it is held down: with a mouse or a finger. The click that ends the hold is left out.
import { useEffect, useRef } from 'react';
import { LONG_PRESS, LONG_PRESS_SLOP } from './gestures';

/** Handlers for the button. onHold: called with it when it was held long enough, on a right click, or on the down arrow key; onClick: on any other click. */
export function useHold(onHold: (button: HTMLElement) => void, onClick: () => void) {
  /** The press under way: where it began and its timer. */
  const press = useRef<{ x: number; y: number; timer: number } | null>(null), held = useRef(false);
  const cancel = () => { if (press.current) clearTimeout(press.current.timer); press.current = null; };
  useEffect(() => cancel, []);
  const hold = (button: HTMLElement) => { cancel(); onHold(button); };
  return {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      cancel();
      held.current = false;
      if (e.button !== 0 || !e.isPrimary) return;
      const button = e.currentTarget;
      press.current = { x: e.clientX, y: e.clientY, timer: window.setTimeout(() => { held.current = true; hold(button); }, LONG_PRESS) };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const p = press.current;
      if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > LONG_PRESS_SLOP) cancel();
    },
    onPointerUp: cancel, onPointerLeave: cancel, onPointerCancel: cancel,
    // A finger that rests also asks for a context menu, before or after the timer
    onContextMenu: (e: React.MouseEvent<HTMLElement>) => { e.preventDefault(); if (!held.current) { held.current = press.current !== null; hold(e.currentTarget); } },
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => { if (e.key === 'ArrowDown') { e.preventDefault(); hold(e.currentTarget); } },
    onClick: (e: React.MouseEvent) => {
      // One from the keyboard has no press before it, and so no hold to end
      if (held.current && e.detail > 0) { held.current = false; return; }
      onClick();
    },
  };
}
