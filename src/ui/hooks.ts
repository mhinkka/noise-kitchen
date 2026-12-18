// Small hooks shared by the UI. They keep render pure: refs are only written in effects and handlers.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { getSettings } from './settings';

/**
 * A ref that always holds the value from the latest committed render, for event listeners and
 * animation loops set up once. It is updated in a layout effect, never during render.
 */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => { ref.current = value; });
  return ref;
}

/** One drawing callback, and whether it must keep running even when live displays are off. */
interface Drawer { cb: { current: () => void }; always: boolean }

const drawers = new Set<Drawer>();
let frameId = 0, lastDraw = 0;

/**
 * The one animation loop every live display shares. Each screen frame it decides from the settings
 * whether this is a frame to draw, so a slower display rate means less work, not more.
 */
function frame(now: number) {
  frameId = drawers.size ? requestAnimationFrame(frame) : 0;
  const rate = getSettings().uiRate;
  // A little slack, so 30/s on a 60 Hz screen draws every other frame rather than drifting
  const due = rate === 'full' || (rate > 0 && now - lastDraw >= 1000 / rate - 4);
  if (due) lastDraw = now;
  for (const d of drawers) if (due || d.always) d.cb.current();
}

/**
 * Runs cb on animation frames while the component is mounted, always calling the latest cb, at the
 * display rate chosen in the settings: every frame, a few times a second, or not at all. always: run
 * on every frame whatever the setting, for what must stay current, such as a recording's clock.
 */
export function useRaf(cb: () => void, always = false) {
  const cbRef = useLatest(cb);
  useEffect(() => {
    const d: Drawer = { cb: cbRef, always };
    drawers.add(d);
    if (!frameId) frameId = requestAnimationFrame(frame);
    return () => { drawers.delete(d); };
  }, [cbRef, always]);
}
