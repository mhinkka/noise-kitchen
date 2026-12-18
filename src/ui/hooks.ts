// Small hooks shared by the UI. They keep render pure: refs are only written in effects and handlers.
import { useEffect, useLayoutEffect, useRef } from 'react';

/**
 * A ref that always holds the value from the latest committed render, for event listeners and
 * animation loops set up once. It is updated in a layout effect, never during render.
 */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => { ref.current = value; });
  return ref;
}

/** Runs cb on every animation frame while the component is mounted, always calling the latest cb. */
export function useRaf(cb: () => void) {
  const cbRef = useLatest(cb);
  useEffect(() => {
    let id = 0;
    const frame = () => { cbRef.current(); id = requestAnimationFrame(frame); };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [cbRef]);
}
