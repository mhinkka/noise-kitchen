// Playing keys drawn on the screen with the pointer: press one, slide across others, release anywhere. Shared by the KEYS module and the
// keys at the left of the piano roll.
import { useEffect, useMemo, useRef } from 'react';
import { useLatest } from './hooks';

/** What playing does. press: called before the first note of a press, not while sliding, where the browser lets sound start. */
export interface KeyPlaying { on(pitch: number): void; off(pitch: number): void; press?(): void }

/** What a key on the screen listens to. */
export interface KeyHandlers { onPointerDown(e: React.PointerEvent): void; onPointerEnter(e: React.PointerEvent): void }

/** Gives each key, by its pitch, what makes it playable. What it returns stays the same between renders. */
export function usePointerKeys(playing: KeyPlaying): (pitch: number) => KeyHandlers {
  const now = useLatest(playing), held = useRef<number | null>(null);
  useEffect(() => {
    const up = () => {
      if (held.current === null) return;
      now.current.off(held.current);
      held.current = null;
    };
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    return () => { removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
  }, [now]);
  return useMemo(() => {
    /** Goes from the key held, if any, to another. */
    const go = (pitch: number) => {
      if (held.current !== null) now.current.off(held.current);
      held.current = pitch;
      now.current.on(pitch);
    };
    return (pitch: number) => ({
      onPointerDown: e => {
        if (e.button !== 0) return;
        e.preventDefault();
        // A finger holds on to the key it pressed, unless told to let go: the others would not notice it
        (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
        now.current.press?.();
        go(pitch);
      },
      onPointerEnter: e => { if (held.current !== null && e.buttons) go(pitch); },
    });
  }, [now]);
}
