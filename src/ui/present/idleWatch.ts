// Tells when nobody has touched the mouse, the screen or a key for a moment, so that the full screen view can hide its toolbar while the song
// plays. See decision 194.
import { useEffect, useState, type RefObject } from 'react';

/** How long nothing must happen, in milliseconds. */
export const IDLE_AFTER = 3000;
/** What counts as doing something. */
const DEEDS = ['pointermove', 'pointerdown', 'pointerup', 'pointercancel', 'wheel', 'keydown', 'change'] as const;

/** Watches the user. tell: called on every change, with whether the user is idle; onBar: whether an event is on the toolbar, over which a mouse at rest is not idle. */
export class IdleWatch {
  #idle = false;
  #pressed = false;
  #at = '';
  #timer?: ReturnType<typeof setTimeout>;

  constructor(private readonly tell: (idle: boolean) => void, private readonly onBar: (e: Event) => boolean, private readonly page: EventTarget = window) {
    for (const d of DEEDS) page.addEventListener(d, this.#deed, { capture: true, passive: true });
    this.#wait();
  }

  /** Watches no more. */
  close() {
    clearTimeout(this.#timer);
    for (const d of DEEDS) this.page.removeEventListener(d, this.#deed, { capture: true });
  }

  #deed = (e: Event) => {
    const { type, pointerType, screenX, screenY } = e as PointerEvent;
    if (type === 'pointermove') {
      // Browsers also send moves of a mouse at rest, when the page changes under it
      const at = `${screenX},${screenY}`;
      if (at === this.#at) return;
      this.#at = at;
    }
    if (type === 'pointerdown') this.#pressed = true;
    if (type === 'pointerup' || type === 'pointercancel') this.#pressed = false;
    this.#set(false);
    clearTimeout(this.#timer);
    // A finger does not rest on what it tapped, but the list that a tap opened must stay
    const rests = type.startsWith('pointer') && this.onBar(e) && (pointerType === 'mouse' || (e.target as Partial<Element> | null)?.tagName === 'SELECT');
    if (!this.#pressed && !rests) this.#wait();
  };

  #wait() { this.#timer = setTimeout(() => this.#set(true), IDLE_AFTER); }

  #set(idle: boolean) {
    if (idle === this.#idle) return;
    this.#idle = idle;
    this.tell(idle);
  }
}

/** Whether the toolbar is to be hidden: the user is idle and not on it. on: whether it may hide at all. */
export function useIdle(on: boolean, bar: RefObject<HTMLElement>): boolean {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (!on) return;
    const watch = new IdleWatch(setIdle, e => !!bar.current?.contains(e.target as Node | null));
    return () => { watch.close(); setIdle(false); };
  }, [on, bar]);
  return on && idle;
}
