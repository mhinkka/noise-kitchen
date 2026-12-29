// Whether there is a computer keyboard to play on, for hints that name its keys. A page cannot ask, so it is taken from what it can tell: where there is
// a mouse or a trackpad there is a keyboard too, and on a device with only a touch screen there is one once a key of it is pressed.
import { useSyncExternalStore } from 'react';

/** Watches for a keyboard (an Observer). */
export class KeyboardWatch {
  #there: boolean;
  readonly #listeners = new Set<() => void>();

  /** mouse: whether the device has a pointer as exact as a mouse; page: where keys are heard. */
  constructor(mouse: boolean, page: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>) {
    this.#there = mouse;
    if (mouse) return;
    const pressed = (e: Event) => {
      // The keyboard on the screen shows only for typing, and has no places of keys to tell
      if (!(e as KeyboardEvent).code || (e.target as HTMLElement | null)?.closest?.('input,select,textarea,[contenteditable=true]')) return;
      page.removeEventListener('keydown', pressed, { capture: true });
      this.#there = true;
      this.#listeners.forEach(cb => cb());
    };
    page.addEventListener('keydown', pressed, { capture: true });
  }

  /** Whether there is one, as far as is known. */
  readonly there = () => this.#there;
  /** Calls cb once one is noticed. Returns a function that stops listening. */
  readonly subscribe = (cb: () => void) => { this.#listeners.add(cb); return () => { this.#listeners.delete(cb); }; };
}

let watch: KeyboardWatch | undefined;
const theWatch = () => (watch ??= new KeyboardWatch(matchMedia('(any-hover:hover) and (any-pointer:fine)').matches, window));

/** Whether there is a computer keyboard now, as far as is known. */
export const keyboardThere = () => theWatch().there();
/** The same as a hook. */
export const useKeyboardThere = () => useSyncExternalStore(cb => theWatch().subscribe(cb), () => theWatch().there());
