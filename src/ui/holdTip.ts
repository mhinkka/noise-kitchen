// Long press to read a tooltip on a touch screen. A touch screen has no hover, and a tap on a menu entry
// chooses it, so entries marked data-tip-hold open their tooltip when a finger rests on them instead.
// The click the browser sends when that finger lifts is swallowed, so reading an entry's tooltip
// never chooses it.
import { LONG_PRESS, LONG_PRESS_SLOP } from './gestures';

/** The attribute that marks an element whose tooltip opens on a long press. */
export const TIP_HOLD = 'data-tip-hold';

/** How long after the finger lifts a click still counts as the one that ends the long press, in ms. */
const CLICK_AFTER = 700;

/**
 * Watches touches on the page for long presses on elements marked TIP_HOLD, and calls show(el) when one
 * has rested long enough without moving away. Returns a function that stops watching.
 */
export function watchHoldTips(show: (el: HTMLElement) => void): () => void {
  /** The press under way: its element, pointer, start point and timer. */
  let press: { el: HTMLElement; id: number; x: number; y: number; timer: number } | null = null;
  /** Until when the next click is swallowed, after a long press opened a tooltip. */
  let swallowUntil = 0;
  /** Whether the press under way already opened its tooltip. */
  let held = false;

  const cancel = () => { if (press) clearTimeout(press.timer); press = null; };
  const down = (e: PointerEvent) => {
    cancel();
    held = false;
    if (e.pointerType === 'mouse' || !e.isPrimary || !(e.target instanceof Element)) return;
    const el = e.target.closest<HTMLElement>(`[${TIP_HOLD}]`);
    if (!el) return;
    const timer = window.setTimeout(() => {
      press = null;
      if (!el.isConnected) return;
      held = true;
      navigator.vibrate?.(15);
      show(el);
    }, LONG_PRESS);
    press = { el, id: e.pointerId, x: e.clientX, y: e.clientY, timer };
  };
  const move = (e: PointerEvent) => {
    // Scrolling the menu, or sliding off the entry, is not a long press
    if (press && e.pointerId === press.id && Math.hypot(e.clientX - press.x, e.clientY - press.y) > LONG_PRESS_SLOP) cancel();
  };
  const up = () => {
    cancel();
    if (held) swallowUntil = performance.now() + CLICK_AFTER;
    held = false;
  };
  const click = (e: MouseEvent) => {
    if (performance.now() > swallowUntil) return;
    swallowUntil = 0;
    e.preventDefault();
    e.stopPropagation();
  };
  /** Some browsers open their own menu on a long press: not over an entry whose tooltip it opens. */
  const contextMenu = (e: Event) => {
    if (e.target instanceof Element && e.target.closest(`[${TIP_HOLD}]`) && (held || press)) e.preventDefault();
  };

  addEventListener('pointerdown', down, true);
  addEventListener('pointermove', move, true);
  addEventListener('pointerup', up, true);
  addEventListener('pointercancel', cancel, true);
  addEventListener('click', click, true);
  addEventListener('contextmenu', contextMenu, true);
  return () => {
    cancel();
    removeEventListener('pointerdown', down, true);
    removeEventListener('pointermove', move, true);
    removeEventListener('pointerup', up, true);
    removeEventListener('pointercancel', cancel, true);
    removeEventListener('click', click, true);
    removeEventListener('contextmenu', contextMenu, true);
  };
}
