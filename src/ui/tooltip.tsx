import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ModuleChips, readTipModules } from './moduleChips';
import { getSettings } from './settings';
import { watchHoldTips } from './holdTip';

/** Reads the peak voltage at a jack: null when nothing is plugged in. */
export type JackVolts = (moduleId: string, port: string, out: boolean) => number | null;

/** A jack's tooltip line: how strong its signal is right now, updated about ten times a second. */
function JackSignal({ el, volts }: { el: HTMLElement; volts: JackVolts }) {
  const [v, setV] = useState<number | null>(null);
  useEffect(() => {
    const read = () => setV(volts(el.dataset.m!, el.dataset.p!, el.dataset.dir === 'o'));
    read();
    // Read ten times a second, or as often as the live displays redraw if that is slower; never when they are off
    const rate = getSettings().uiRate;
    if (rate === 0) return;
    const t = window.setInterval(read, rate === 'full' ? 100 : Math.max(100, 1000 / rate));
    return () => window.clearInterval(t);
  }, [el, volts]);
  if (v === null) return <span className="tipsig off">Not patched</span>;
  // The bar fills at 10 V, the level of gates and of the strongest control voltages
  return (
    <span className="tipsig">
      <i style={{ width: `${Math.min(100, v * 10)}%` }} />
      Signal now: {v < 0.005 ? 'silent' : `${v.toFixed(v < 1 ? 2 : 1)} V peak`}
    </span>
  );
}

/**
 * How a tap on a jack opens its tooltip on a touch screen. Only a plain tap counts, so the other
 * gestures on jacks keep working: a drag (cable), a hold (extra cable) and a double tap (unplug).
 */
export interface JackTaps {
  /** The jack a touch at (x, y) on target is meant for, or null (for example a knob beside a jack). */
  find(x: number, y: number, target: EventTarget | null): HTMLElement | null;
  /** A press held this long, in ms, is a hold, not a tap. */
  holdMs: number;
  /** A finger moving further than this, in pixels, is a drag. */
  slop: number;
  /** A second tap within this many ms is a double tap: the tooltip waits this long before it opens. */
  doubleMs: number;
}

/**
 * One tooltip for the whole page. Any element with data-tip (and optionally data-tip-title)
 * gets it on hover after a short delay, or at once on keyboard focus. Jacks (data-jack, with
 * data-m, data-p and data-dir) also show their live signal strength, read through volts.
 * With taps, a tap on a jack opens its tooltip on a touch screen; the next touch anywhere closes it.
 * A long press opens the tooltip of an element marked data-tip-hold, such as an instrument in a menu.
 */
export function Tooltip({ volts, taps }: { volts?: JackVolts; taps?: JackTaps }) {
  const [tip, setTip] = useState<{ title: string; text: string; r: DOMRect; el: HTMLElement } | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let timer = 0, cur: HTMLElement | null = null, pressed = false;
    const find = (t: EventTarget | null, x?: number, y?: number) =>
      (t instanceof Element ? t.closest<HTMLElement>('[data-tip]') : null) ??
      // a cable end drawn over a jack should not hide the jack's tooltip
      (x === undefined ? null : document.elementsFromPoint(x, y!).map(e => e.closest<HTMLElement>('[data-jack]')).find(Boolean) ?? null);
    const show = (el: HTMLElement) => setTip({ title: el.dataset.tipTitle ?? '', text: el.dataset.tip ?? '', r: el.getBoundingClientRect(), el });
    const hide = () => { clearTimeout(timer); cur = null; setTip(null); };
    const over = (e: PointerEvent) => {
      const el = find(e.target, e.clientX, e.clientY);
      if (el === cur) return;
      hide();
      if (!el || pressed || e.pointerType === 'touch') return;
      cur = el;
      const wait = getSettings().tipDelay;
      if (wait) timer = window.setTimeout(() => show(el), wait);
    };
    /** A touch that may become a tap on a jack, and the last tap that ended, to spot double taps. */
    let press: { el: HTMLElement; id: number; x: number; y: number; t: number } | null = null;
    let lastTap: { el: HTMLElement; t: number } | null = null;
    let tapTimer = 0;
    const down = (e: PointerEvent) => {
      pressed = true;
      hide();
      window.clearTimeout(tapTimer); // a second tap cancels the first one's tooltip
      const el = taps && e.pointerType === 'touch' && e.isPrimary ? taps.find(e.clientX, e.clientY, e.target) : null;
      press = el ? { el, id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() } : null;
    };
    const move = (e: PointerEvent) => {
      if (press && e.pointerId === press.id && Math.hypot(e.clientX - press.x, e.clientY - press.y) > taps!.slop) press = null;
    };
    const up = (e: PointerEvent) => {
      pressed = false;
      const p = press;
      press = null;
      if (!p || !taps || e.pointerId !== p.id) return;
      const now = performance.now();
      // A hold, a drag that came back, or a finger lifted over another jack is not a tap
      if (now - p.t > taps.holdMs || Math.hypot(e.clientX - p.x, e.clientY - p.y) > taps.slop) return;
      if (taps.find(e.clientX, e.clientY, e.target) !== p.el) return;
      if (lastTap?.el === p.el && now - lastTap.t < taps.doubleMs) { lastTap = null; return; } // a double tap
      lastTap = { el: p.el, t: now };
      tapTimer = window.setTimeout(() => { if (p.el.isConnected) { cur = p.el; show(p.el); } }, taps.doubleMs);
    };
    const focus = (e: FocusEvent) => {
      const el = find(e.target);
      if (el && (e.target as Element).matches(':focus-visible')) { cur = el; show(el); }
    };
    // A finger resting on a menu entry opens its tooltip (see holdTip.ts)
    const stopHolds = watchHoldTips(el => { clearTimeout(timer); cur = el; show(el); });
    addEventListener('pointerover', over);
    addEventListener('pointerdown', down, true);
    addEventListener('pointermove', move, true);
    addEventListener('pointerup', up, true);
    addEventListener('focusin', focus);
    addEventListener('focusout', hide);
    addEventListener('scroll', hide, true);
    addEventListener('keydown', hide);
    return () => {
      clearTimeout(timer);
      clearTimeout(tapTimer);
      stopHolds();
      removeEventListener('pointerover', over);
      removeEventListener('pointerdown', down, true);
      removeEventListener('pointermove', move, true);
      removeEventListener('pointerup', up, true);
      removeEventListener('focusin', focus);
      removeEventListener('focusout', hide);
      removeEventListener('scroll', hide, true);
      removeEventListener('keydown', hide);
    };
  }, [taps]);

  // Place below the control, or above it when there is no room, kept inside the window (over the control
  // when it fits neither). With
  // data-tip-side (menu entries), place it beside the control instead: on that side ("right" or "left"),
  // else the other side, else below or above.
  useLayoutEffect(() => {
    if (!tip || !box.current) { setPos(null); return; }
    const b = box.current.getBoundingClientRect(), r = tip.r, m = 8;
    const side = tip.el.dataset.tipSide;
    if (side === 'right' || side === 'left') {
      const right = r.right + m, left = r.left - m - b.width;
      const fitsRight = right + b.width <= innerWidth - m, fitsLeft = left >= m;
      const x = side === 'right' ? (fitsRight ? right : fitsLeft ? left : null) : (fitsLeft ? left : fitsRight ? right : null);
      // Beside the control, moved up to fit; a tooltip taller than the window keeps its top in view
      if (x !== null) { setPos({ x, y: Math.max(m, Math.min(r.top, innerHeight - b.height - m)) }); return; }
      // No room on either side (a narrow window): below or above, as for other controls
    }
    const x = Math.min(Math.max(m, r.left + r.width / 2 - b.width / 2), innerWidth - b.width - m);
    const below = r.bottom + m, above = r.top - b.height - m;
    // Too tall for either (a long tooltip on a phone): as low as it fits, over the control, top in view
    const y = below + b.height < innerHeight - m ? below : above >= m ? above : Math.max(m, innerHeight - b.height - m);
    setPos({ x, y });
  }, [tip]);

  const mods = tip ? readTipModules(tip.el) : null;
  if (!tip || (!tip.text && !mods)) return null;
  return (
    <div ref={box} className="tip" role="tooltip" style={pos ? { left: pos.x, top: pos.y } : { visibility: 'hidden', left: 0, top: 0 }}>
      {tip.title && <b>{tip.title}</b>}
      {tip.text && <span>{tip.text}</span>}
      {mods && <div className="tipmods"><b>Modules</b><ModuleChips uses={mods} /></div>}
      {volts && tip.el.dataset.jack !== undefined && tip.el.dataset.m && <JackSignal el={tip.el} volts={volts} />}
    </div>
  );
}
