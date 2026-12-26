// Giving the keyboard to the number that a little box asks for, with the number selected, so that it can be typed over at once and Enter takes it.
import { useEffect, useRef, type RefObject } from 'react';

/** The field of a box to give the keyboard to as it opens. */
export function useFieldFocus(): RefObject<HTMLInputElement> {
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // After the menu, which gives the keyboard to its first entry
    const t = requestAnimationFrame(() => { field.current?.focus(); field.current?.select(); });
    return () => cancelAnimationFrame(t);
  }, []);
  return field;
}
