// The computer key that plays a note, shown as a little key cap: the same on the keys of KEYS, and on the keys and the drums of the piano roll.
import { useKeyboardThere } from './keyboardThere';

/** The cap with this letter on it. Nothing without a letter, or where there is no computer keyboard to play on. */
export function KeyCap({ letter }: { letter?: string }) {
  const keyboard = useKeyboardThere();
  return keyboard && letter ? <kbd className="keycap">{letter}</kbd> : null;
}
