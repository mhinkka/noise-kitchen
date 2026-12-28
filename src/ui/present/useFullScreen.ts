// The Present view over the whole screen. The page itself goes full screen, so that menus and messages still show, and the view lies over the rest
// of it (styles/37-lyrics.css). Where a browser refuses that, as on iPhones or inside another page, it fills the window.
import { useEffect, useSyncExternalStore } from 'react';

/** Whether the view fills the screen (an Observer store), so that it can also be asked for from outside the view. */
class FullScreen {
  #on = false;
  readonly #listeners = new Set<() => void>();

  /** Whether it is on. */
  get on() { return this.#on; }

  /** Calls fn on every change; returns the call that stops it. */
  subscribe = (fn: () => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; };

  /** Switches it. On, it must be called from a click or a key, or the browser refuses the screen. */
  set = (on: boolean) => {
    if (on) void document.documentElement.requestFullscreen?.().catch(() => { /* it fills the window then */ });
    if (on === this.#on) return;
    this.#on = on;
    this.#listeners.forEach(fn => fn());
  };
}

/** The app's one full screen. */
export const fullScreen = new FullScreen();

/** Whether the view fills the screen, and what switches it. For the view itself: it ends as the view goes. */
export function useFullScreen(): [boolean, (on: boolean) => void] {
  const full = useSyncExternalStore(fullScreen.subscribe, () => fullScreen.on);
  useEffect(() => () => fullScreen.set(false), []);
  useEffect(() => {
    if (!full) return;
    // The browser leaves by itself with Esc, and says so only afterwards
    const changed = () => { if (!document.fullscreenElement) fullScreen.set(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !(e.target as HTMLElement | null)?.closest?.('.modmenu,[role=dialog]')) fullScreen.set(false); };
    document.addEventListener('fullscreenchange', changed);
    addEventListener('keydown', key);
    return () => {
      document.removeEventListener('fullscreenchange', changed);
      removeEventListener('keydown', key);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, [full]);
  return [full, fullScreen.set];
}
