// Keyboard shortcuts as they are written on this device (see core/shortcuts.ts): with ⌘ on a Mac and on an iPad with a keyboard, and not at all on a
// touch screen without one.
import { shortcutFor, shortcutsIn, type KeyboardKind } from '../core/shortcuts';
import { keyboardThere, useKeyboardThere } from './keyboardThere';

/** Whether the computer is Apple's, whose keyboards have ⌘. */
const apple = /mac|iphone|ipad|ipod/i.test(typeof navigator === 'undefined' ? '' : navigator.platform || navigator.userAgent);
const kind = (there: boolean): KeyboardKind => (!there ? 'none' : apple ? 'mac' : 'pc');

/** A text as it reads here: for tooltips and messages that name shortcuts. The page's own tooltip and messages do this themselves; a `title` has to. */
export const keysIn = (text: string) => shortcutsIn(text, kind(keyboardThere()));

/** The keyboard at hand, as a hook: one may come later on a touch screen. */
export const useKeyboardKind = (): KeyboardKind => kind(useKeyboardThere());

/** What writes the shortcut of a menu entry here, as a hook: a keyboard may come while the menu is open. */
export function useShortcuts(): (keys: string | undefined) => string | undefined {
  const on = useKeyboardKind();
  return keys => shortcutFor(keys, on);
}
