// Small hooks shared by the UI. They keep render pure: refs are only written in effects and handlers.
import { useContext, useEffect, useLayoutEffect, useRef } from 'react';
import { PanelContext } from './context';
import { getSettings } from './settings';
import { colors } from './themes';

/**
 * A ref that always holds the value from the latest committed render, for event listeners and
 * animation loops set up once. It is updated in a layout effect, never during render.
 */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => { ref.current = value; });
  return ref;
}

/**
 * One drawing callback, whether it must keep running even when live displays are off, and whose it
 * is: a module id, or RACK for the rack's own displays (glowing jacks and plugs).
 */
interface Drawer { cb: { current: () => void }; always: boolean; owner: string }

/** The owner of drawing done outside any module panel. */
export const RACK = '';

const drawers = new Set<Drawer>();
let frameId = 0, lastDraw = 0;
/** The colours drawn with last: a new theme shows on displays that stand still too. */
let drawnWith = colors();

/** How long one reading of the redraw load spans, in ms. */
const LOAD_WINDOW = 1000;
/** Time spent redrawing in the window being counted, when that window began, and the last finished reading. */
let busy = 0, windowStart = 0, lastLoad = 0;
/** The same, per owner. */
let busyBy = new Map<string, number>(), lastBy = new Map<string, number>();

/**
 * The share of the page's time spent redrawing live displays (scopes, meters, lights) over the last
 * second, 0–1: the script time of the shared animation loop. The browser's own painting afterwards is
 * not included. Reads 0 when the displays are off or nothing is drawn.
 */
export function uiLoad() {
  // With no frames running (tab hidden, displays off) the last reading would otherwise stay forever
  return performance.now() - windowStart > 2 * LOAD_WINDOW ? 0 : lastLoad;
}

/** uiLoad split by owner: module id → share, and RACK for the jack lights. */
export function uiLoadByOwner(): ReadonlyMap<string, number> {
  return performance.now() - windowStart > 2 * LOAD_WINDOW ? new Map() : lastBy;
}

/**
 * The one animation loop every live display shares. Each screen frame it decides from the settings
 * whether this is a frame to draw, so a slower display rate means less work, not more.
 */
function frame(now: number) {
  frameId = drawers.size ? requestAnimationFrame(frame) : 0;
  const rate = getSettings().uiRate, look = colors();
  // A little slack, so 30/s on a 60 Hz screen draws every other frame rather than drifting
  const due = look !== drawnWith || rate === 'full' || (rate > 0 && now - lastDraw >= 1000 / rate - 4);
  if (due) { lastDraw = now; drawnWith = look; }
  const t0 = performance.now();
  let t = t0;
  for (const d of drawers) {
    if (!due && !d.always) continue;
    d.cb.current();
    const after = performance.now();
    busyBy.set(d.owner, (busyBy.get(d.owner) ?? 0) + after - t);
    t = after;
  }
  busy += t - t0;
  if (t - windowStart >= LOAD_WINDOW) {
    const span = t - windowStart;
    lastLoad = windowStart ? busy / span : 0;
    lastBy = new Map(windowStart ? [...busyBy].map(([k, v]) => [k, v / span]) : []);
    busy = 0; busyBy = new Map(); windowStart = t;
  }
}

/**
 * Runs cb on animation frames while the component is mounted, always calling the latest cb, at the
 * display rate chosen in the settings: every frame, a few times a second, or not at all. always: run
 * on every frame whatever the setting, for what must stay current, such as a recording's clock.
 */
export function useRaf(cb: () => void, always = false) {
  const cbRef = useLatest(cb);
  // Inside a module panel the drawing counts as that module's, for the CPU meter's list
  const owner = useContext(PanelContext)?.mod.id ?? RACK;
  useEffect(() => {
    const d: Drawer = { cb: cbRef, always, owner };
    drawers.add(d);
    if (!frameId) frameId = requestAnimationFrame(frame);
    return () => { drawers.delete(d); };
  }, [cbRef, always, owner]);
}
