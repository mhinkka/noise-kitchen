// Rectangle selection: drag across the empty rack to select every module the rectangle touches.
// With a mouse or pen the drag starts at once; on a touch screen a one-finger drag scrolls, so the
// finger has to rest on the empty rack for a moment first (a long press), then drag.
import { useCallback, useEffect, useRef, useState } from 'react';
import { rackScale } from './zoom';

/** How long a finger rests on the empty rack before it starts a selection, in milliseconds. */
const TOUCH_HOLD = 450;
/** How far a press may move and still count as resting, or as a click, in pixels. */
const SLOP = 10;
/** Distance from the scroller's top or bottom edge at which a selection drag scrolls the rack, in pixels. */
const EDGE = 40;

/** A rectangle in the rack's own, unzoomed pixels. */
export interface RackRect { x: number; y: number; w: number; h: number }

/** Touch handlers a drag installs while it runs (see the app's touch lock). */
export interface TouchDragHandlers { move(x: number, y: number): void; end(x: number, y: number, cancelled: boolean): void }

/** Whether a pointer press landed on empty rack: the background, not a module, cable or control. */
export const isRackBackground = (t: EventTarget | null) =>
  t instanceof Element && (t.classList.contains('rack') || t.classList.contains('zoombox') || t.classList.contains('scroller'));

/**
 * Drives rectangle selection on the rack. Returns the press handler for the scroller and the rectangle
 * to draw (null when none). While dragging, the selection updates live: the modules the rectangle
 * touches, added to the earlier selection when the press held Shift, Ctrl or ⌘. A press that does not
 * move clears the selection, as a click on the empty rack always has.
 *
 * @param touchLock Stops a touch from scrolling the page, from the moment the selection starts.
 * @param touchDrag Receives the finger's moves once locked: Safari may cancel the pointer then.
 */
export function useRectSelect({ rack, scroller, selected, setSelected, touchLock, touchDrag }: {
  rack: React.RefObject<HTMLElement>;
  scroller: React.RefObject<HTMLElement>;
  selected(): string[];
  setSelected(ids: string[]): void;
  touchLock: React.RefObject<((el: Element) => void) | null>;
  touchDrag: React.MutableRefObject<TouchDragHandlers | null>;
}) {
  const [box, setBox] = useState<RackRect | null>(null);
  /** Ends the selection under way, if any, and removes its listeners. */
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary || !isRackBackground(e.target) || !rack.current) return;
    stop.current?.();
    const touch = e.pointerType === 'touch';
    const add = e.shiftKey || e.ctrlKey || e.metaKey;
    const base = add ? selected() : [];
    /** Client point → rack point (the rack may be zoomed and scrolled). */
    const toRack = (x: number, y: number) => {
      const r = rack.current!.getBoundingClientRect(), z = rackScale(rack.current!);
      return { x: (x - r.left) / z, y: (y - r.top) / z };
    };
    const x0 = e.clientX, y0 = e.clientY;
    const start = toRack(x0, y0);
    let active = false, done = false, last = { x: x0, y: y0 }, raf = 0, hold = 0;

    /** Redraws the rectangle to the pointer and selects what it touches. */
    const update = () => {
      const p = toRack(last.x, last.y);
      const r = { x: Math.min(start.x, p.x), y: Math.min(start.y, p.y), w: Math.abs(p.x - start.x), h: Math.abs(p.y - start.y) };
      setBox(r);
      const hits = [...rack.current!.querySelectorAll<HTMLElement>('[data-mod]')].filter(el => {
        const b = el.getBoundingClientRect(), a = toRack(b.left, b.top), c = toRack(b.right, b.bottom);
        return a.x < r.x + r.w && c.x > r.x && a.y < r.y + r.h && c.y > r.y;
      }).map(el => el.dataset.mod!);
      setSelected([...new Set([...base, ...hits])]);
    };
    /** Scrolls the rack while the pointer is near the scroller's top or bottom, so a selection can grow past the screen. */
    const autoScroll = () => {
      raf = 0;
      const s = scroller.current;
      if (!active || !s) return;
      const r = s.getBoundingClientRect();
      const v = last.y < r.top + EDGE ? last.y - (r.top + EDGE) : last.y > r.bottom - EDGE ? last.y - (r.bottom - EDGE) : 0;
      if (!v) return;
      s.scrollTop += Math.max(-20, Math.min(20, v / 2));
      update();
      raf = requestAnimationFrame(autoScroll);
    };
    const begin = () => {
      active = true;
      if (touch) {
        navigator.vibrate?.(15);
        touchLock.current?.(e.target as Element);
        touchDrag.current = { move: (x, y) => moveTo(x, y), end: (_x, _y, cancelled) => finish(!cancelled) };
      }
      update();
    };
    const moveTo = (x: number, y: number) => {
      last = { x, y };
      if (!active) {
        if (Math.hypot(x - x0, y - y0) <= SLOP) return;
        if (touch) { done = true; cleanup(); return; } // a finger moving before the hold is a scroll
        begin();
      }
      update();
      if (!raf) raf = requestAnimationFrame(autoScroll);
    };
    // Both the pointer and the touch events may end it: act on the first only
    const finish = (commit: boolean) => {
      if (done) return;
      done = true;
      const was = active;
      cleanup();
      if (!was && commit && !add) setSelected([]); // a plain click on the empty rack
      if (was && !commit) setSelected(base);
    };
    const pm = (ev: PointerEvent) => { if (ev.pointerId === e.pointerId) moveTo(ev.clientX, ev.clientY); };
    const pu = (ev: PointerEvent) => { if (ev.pointerId === e.pointerId) finish(true); };
    // Safari may cancel a touch pointer mid-drag; the touch handlers then carry on
    const pc = (ev: PointerEvent) => { if (ev.pointerId === e.pointerId && !(touch && active)) finish(false); };
    const esc = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && active) { ev.stopPropagation(); finish(false); } };
    function cleanup() {
      window.clearTimeout(hold);
      cancelAnimationFrame(raf);
      removeEventListener('pointermove', pm);
      removeEventListener('pointerup', pu);
      removeEventListener('pointercancel', pc);
      removeEventListener('keydown', esc, true);
      if (touchDrag.current && touch) touchDrag.current = null;
      active = false;
      stop.current = null;
      setBox(null);
    }
    addEventListener('pointermove', pm);
    addEventListener('pointerup', pu);
    addEventListener('pointercancel', pc);
    addEventListener('keydown', esc, true);
    if (touch) hold = window.setTimeout(begin, TOUCH_HOLD);
    stop.current = cleanup;
  }, [rack, scroller, selected, setSelected, touchLock, touchDrag]);

  return { onPointerDown, box };
}
