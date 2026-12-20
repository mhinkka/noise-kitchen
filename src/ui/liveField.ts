// A text field of a dialog that changes the instrument or the song as you type.
import { useRef } from 'react';

/**
 * Handlers for a text field that applies every change at once. The first change after the field gets focus
 * is fresh, for starting a new undo step, so one burst of typing undoes as one.
 */
export function useLiveField(onChange: (v: string, fresh: boolean) => void) {
  const fresh = useRef(true);
  return {
    onFocus: () => { fresh.current = true; },
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { onChange(e.target.value, fresh.current); fresh.current = false; },
  };
}
