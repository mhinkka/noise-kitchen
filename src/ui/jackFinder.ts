// Finding jacks under a pointer or a fingertip: fingers rarely land exactly on a 28 px jack, and cable
// ends are drawn on top of the jacks they sit in.
import type { End } from '../core/types';
import { DOUBLE_TAP, LONG_PRESS, LONG_PRESS_SLOP } from './gestures';
import type { JackTaps } from './tooltip';

/** A point in pixels. */
export type Pt = { x: number; y: number };


/** The jack at a screen point, even when a cable end is drawn on top of it. */
export const jackAt = (x: number, y: number) =>
  document.elementsFromPoint(x, y).map(e => e.closest<HTMLElement>('[data-jack]')).find(Boolean) ?? null;

/** How far from a jack's centre a fingertip may land and still take hold of it, in pixels. */
export const TOUCH_REACH = 26;

/** Controls a touch keeps for itself even when a jack is within reach. */
export const TOUCH_OWN = 'button,input,select,textarea,a,.overlay,.help,.knob,.kb,.wave,.mod-head,[role=slider],.trk-pane,.split-bar';

/**
 * The jack nearest a touch point, within a fingertip's reach: fingers rarely land exactly on a 28 px jack.
 * dir limits it to inputs ('i') or outputs ('o'), as when dropping a cable end.
 */
export function jackNear(x: number, y: number, dir?: 'i' | 'o') {
  const hit = jackAt(x, y);
  if (hit && (!dir || hit.dataset.dir === dir)) return hit;
  let best: HTMLElement | null = null, bestD = TOUCH_REACH;
  for (const j of document.querySelectorAll<HTMLElement>(dir ? `[data-jack][data-dir="${dir}"]` : '[data-jack]')) {
    const r = j.getBoundingClientRect();
    const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
    if (d < bestD) { best = j; bestD = d; }
  }
  return best;
}

/** Taps on jacks open their tooltips on a touch screen, finding jacks as the cable gestures do. */
export const JACK_TAPS: JackTaps = {
  find: (x, y, t) => (t instanceof Element && t.closest(TOUCH_OWN) ? null : jackNear(x, y)),
  holdMs: LONG_PRESS, slop: LONG_PRESS_SLOP, doubleMs: DOUBLE_TAP,
};

/** The key a jack is kept under in the rack's map of jacks: module, port, and o for an output or i for an input. */
export const jackKey = (e: End, out: boolean) => `${e.m}:${e.p}:${out ? 'o' : 'i'}`;
