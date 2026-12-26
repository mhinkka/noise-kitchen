// Rack zoom, 25% to 200%: buttons in the toolbar, Ctrl or ⌘ with the mouse wheel (or a trackpad pinch),
// and a two-finger pinch on touch screens. The rack is scaled with a CSS transform, so its layout is the
// same at every zoom; code that turns screen points into rack points divides by rackScale.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { watchPinch } from './pinch';

const ZOOM_KEY = 'modsynth.zoom.v1';
export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 2;
/** The levels the buttons step through. */
const STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
/** Where a touch leaves the page to drag something (jacks, knobs, keys) instead of scrolling. */
const TOUCH_CONTROLS = 'button,input,select,textarea,a,.jk,.knob,.kb,.wave,.mod-head,[role=slider]';

const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 100) / 100));

/** How much an element is scaled on screen: 1 unless it sits in the zoomed rack. */
export function rackScale(el: HTMLElement) {
  return el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1;
}

/** The next button level above (dir 1) or below (dir −1) z. */
export function stepZoom(z: number, dir: 1 | -1) {
  const next = dir > 0 ? STEPS.find(s => s > z + 0.001) : [...STEPS].reverse().find(s => s < z - 0.001);
  return next ?? z;
}

type Pt = { x: number; y: number };

/**
 * The rack's zoom. The returned refs go on the scroller, the box inside it, and the rack inside that.
 * The box is sized to the scaled rack and clips it, since a transform leaves the rack's layout size
 * (and so the scrolling area) as it was. zoomTo changes the zoom while keeping one point of the rack
 * still on screen: the point under `at` (a screen point; the scroller's centre if left out), or rackPt.
 */
export function useRackZoom() {
  const scroller = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const rack = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(() => {
    try { const z = parseFloat(localStorage.getItem(ZOOM_KEY) ?? ''); return Number.isFinite(z) ? clampZoom(z) : 1; } catch { return 1; }
  });
  const zoomRef = useRef(zoom);
  /** The rack point (in unzoomed pixels) to bring to the scroller point x, y after the next render. */
  const anchor = useRef<{ rx: number; ry: number; x: number; y: number } | null>(null);

  const zoomTo = useCallback((z: number, at?: Pt, rackPt?: Pt) => {
    const s = scroller.current;
    if (!s) return;
    z = clampZoom(z);
    const r = s.getBoundingClientRect();
    const x = at ? at.x - r.left : s.clientWidth / 2, y = at ? at.y - r.top : s.clientHeight / 2;
    const cur = zoomRef.current;
    anchor.current = rackPt ? { rx: rackPt.x, ry: rackPt.y, x, y } : { rx: (s.scrollLeft + x) / cur, ry: (s.scrollTop + y) / cur, x, y };
    zoomRef.current = z;
    setZoom(z);
  }, []);

  /** Sizes the box to the scaled rack; the rack is at least as tall as the scroller shows. */
  const fit = useCallback(() => {
    const s = scroller.current, b = box.current, r = rack.current, z = zoomRef.current;
    if (!s || !b || !r) return;
    if (z === 1) { b.style.height = ''; r.style.minHeight = ''; return; }
    r.style.minHeight = s.clientHeight / z + 'px';
    b.style.height = r.offsetHeight * z + 'px';
  }, []);
  useEffect(() => {
    const ro = new ResizeObserver(fit);
    if (scroller.current) ro.observe(scroller.current);
    if (rack.current) ro.observe(rack.current);
    return () => ro.disconnect();
  }, [fit]);

  useLayoutEffect(() => {
    fit();
    const a = anchor.current, s = scroller.current;
    if (!a || !s) return;
    anchor.current = null;
    s.scrollLeft = a.rx * zoom - a.x;
    s.scrollTop = a.ry * zoom - a.y;
  }, [zoom, fit]);

  useEffect(() => {
    const t = window.setTimeout(() => { try { localStorage.setItem(ZOOM_KEY, String(zoom)); } catch { /* storage refused */ } }, 300);
    return () => window.clearTimeout(t);
  }, [zoom]);

  // Ctrl or ⌘ + wheel, which is also what a trackpad pinch sends
  useEffect(() => {
    const s = scroller.current;
    if (!s) return;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      e.stopPropagation(); // not a knob turn
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomTo(zoomRef.current * Math.exp(-Math.max(-60, Math.min(60, dy)) * 0.005), { x: e.clientX, y: e.clientY });
    };
    s.addEventListener('wheel', wheel, { passive: false, capture: true });
    return () => s.removeEventListener('wheel', wheel, { capture: true });
  }, [zoomTo]);

  // Two-finger pinch. It starts only when neither finger is on a control, so a cable or knob drag
  // with one finger is not taken over by a second finger landing.
  useEffect(() => {
    const s = scroller.current;
    if (!s) return;
    let z0 = 1, held: Pt = { x: 0, y: 0 };
    return watchPinch(s, {
      begin: (mid, touched) => {
        if (touched.some(el => el?.closest?.(TOUCH_CONTROLS))) return false;
        const r = s.getBoundingClientRect(), z = zoomRef.current;
        z0 = z;
        held = { x: (s.scrollLeft + mid.x - r.left) / z, y: (s.scrollTop + mid.y - r.top) / z };
        return true;
      },
      move: (ratio, mid) => zoomTo(z0 * ratio, mid, held),
    });
  }, [zoomTo]);

  return { scroller, box, rack, zoom, zoomTo };
}

/** The toolbar's zoom buttons: out, the level (click for 100%), in. */
export function ZoomControl({ zoom, zoomTo }: { zoom: number; zoomTo(z: number): void }) {
  return (
    <span className="tgroup zoomctl" title="Rack zoom. Also Ctrl or ⌘ with the mouse wheel, or pinch with two fingers.">
      <button className="icon" aria-label="Zoom out" disabled={zoom <= ZOOM_MIN} onClick={() => zoomTo(stepZoom(zoom, -1))}>−</button>
      <button className="zpct" aria-label={`Zoom ${Math.round(zoom * 100)}%, click for 100%`} onClick={() => zoomTo(1)}>{Math.round(zoom * 100)}%</button>
      <button className="icon" aria-label="Zoom in" disabled={zoom >= ZOOM_MAX} onClick={() => zoomTo(stepZoom(zoom, 1))}>+</button>
    </span>
  );
}
