// A press on the timeline that may turn into a drag, a click or, on a touch screen, a hold. Clips, the
// ruler and the track grips share it. It listens on the window, as what was pressed may be drawn anew, on
// another track, in the middle of the drag.
import { CLICK_SLOP, LONG_PRESS, LONG_PRESS_SLOP } from '../gestures';

/** What a press does. All are optional but the drag's moves. */
export interface PressHandlers {
  /** The pointer has gone further than a click may: the drag begins, right before its first move. */
  start?(e: PointerEvent): void;
  /** The pointer moved during a drag, or the view scrolled under it. */
  move(e: PointerEvent): void;
  /** The drag ended where it was last moved. */
  drop?(): void;
  /** The drag was given up: Esc, a lost window, or the browser taking over the touch. Nothing may have changed. */
  cancel?(): void;
  /** The press ended where it began. */
  click?(e: PointerEvent): void;
  /** A finger rested on the spot, at screen point (x, y). */
  hold?(x: number, y: number): void;
  /** Scrolled while a drag is near its edges. */
  scroller?: HTMLElement | null;
  /** What is dragged only goes up and down, so the view does not scroll sideways. */
  upDown?: boolean;
  /** What is dragged only goes sideways, as on a ruler at the top, so the view does not scroll up or down. */
  sideways?: boolean;
  /** How much of the scroller's left side is covered by the track headers, in pixels. */
  inset?: number;
  /** Moving scrolls the view instead of dragging, as for a finger on empty space. Clicks and holds still count. */
  pan?: boolean;
}

/** How near an edge of the scroller a drag scrolls it, and the most it scrolls in one frame, in pixels. */
const EDGE = 32, MAX_SCROLL = 18;

/** How far to scroll for a pointer at p, with the edges of the view at a and b. */
export const edgeScroll = (p: number, a: number, b: number) =>
  Math.max(-MAX_SCROLL, Math.min(MAX_SCROLL, (p < a + EDGE ? p - (a + EDGE) : p > b - EDGE ? p - (b - EDGE) : 0) / 2));

/** How many drags are under way. */
let drags = 0;
/** Whether something is being dragged, so that a second finger is not taken for a pinch. */
export const isDragging = () => drags > 0;

/** Follows a press from its pointerdown event until the pointer is released. */
export function pressDrag(down: React.PointerEvent, h: PressHandlers) {
  const { pointerId, clientX: x0, clientY: y0 } = down, touch = down.pointerType !== 'mouse';
  const slop = touch ? LONG_PRESS_SLOP : CLICK_SLOP;
  let dragging = false, frame = 0, last = down.nativeEvent;
  const timer = touch && h.hold ? window.setTimeout(() => { stop(); navigator.vibrate?.(15); h.hold!(x0, y0); }, LONG_PRESS) : 0;

  const scroll = () => {
    const s = h.scroller;
    if (!s) return;
    const r = s.getBoundingClientRect(), { scrollLeft, scrollTop } = s;
    if (!h.upDown) s.scrollLeft += edgeScroll(last.clientX, r.left + (h.inset ?? 0), r.right);
    if (!h.sideways) s.scrollTop += edgeScroll(last.clientY, r.top, r.bottom);
    if (s.scrollLeft !== scrollLeft || s.scrollTop !== scrollTop) h.move(last);
    frame = requestAnimationFrame(scroll);
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return;
    last = e;
    if (!dragging) {
      if (Math.hypot(e.clientX - x0, e.clientY - y0) <= slop) return;
      window.clearTimeout(timer);
      if (h.pan) { stop(); return; }
      dragging = true;
      drags++;
      h.start?.(e);
      frame = requestAnimationFrame(scroll);
    }
    h.move(e);
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== pointerId) return;
    stop();
    if (dragging) h.drop?.(); else h.click?.(e);
  };
  const cancel = () => { stop(); if (dragging) h.cancel?.(); };
  // A second finger makes a press that is no drag yet a pinch, or nothing: neither a hold nor a tap
  const other = (e: PointerEvent) => { if (touch && !dragging && e.pointerId !== pointerId) stop(); };
  const cancelled = (e: PointerEvent) => { if (e.pointerId === pointerId) cancel(); };
  // Before everyone else, so that Esc only gives up the drag
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && dragging) { e.stopPropagation(); cancel(); } };
  let over = false;
  function stop() {
    if (dragging && !over) drags--;
    over = true;
    removeEventListener('pointerdown', other, true);
    window.clearTimeout(timer);
    cancelAnimationFrame(frame);
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', up);
    removeEventListener('pointercancel', cancelled);
    removeEventListener('blur', cancel);
    removeEventListener('keydown', key, true);
  }
  addEventListener('pointerdown', other, true);
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', cancelled);
  addEventListener('blur', cancel);
  addEventListener('keydown', key, true);
}
