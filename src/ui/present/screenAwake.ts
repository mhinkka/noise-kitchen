// Keeps the screen of the device on while the Present view shows a song that plays, and for a while after it stops, so that it does not go dark
// before an audience. The browser does it (the Screen Wake Lock); where it cannot or will not, the screen dims as always. See decision 193.
import { useEffect } from 'react';
import type { Engine } from '../../audio/Engine';

/** How long the screen stays on after the song stops, in milliseconds: long enough to talk between two songs. */
export const AWAKE_AFTER = 10 * 60_000;

/** What a browser gives for keeping the screen on: it says when it ends, which it also does by itself, as when another tab is shown. */
type Lock = Pick<WakeLockSentinel, 'release' | 'addEventListener'>;
/** The page, as far as it is asked whether it is in sight. */
type Page = Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;

/** Asks the browser to keep the screen on. Rejects or gives nothing where that cannot be. */
const askBrowser = async (): Promise<Lock | undefined> => navigator.wakeLock?.request('screen');

/** Keeps the screen on for a song: tell it with follow whether the song plays, and close it at the end. */
export class ScreenAwake {
  #playing = false;
  #wanted = false;
  #asking = false;
  #lock?: Lock;
  #timer?: ReturnType<typeof setTimeout>;

  constructor(private readonly ask: () => Promise<Lock | undefined> = askBrowser, private readonly page: Page = document) {
    page.addEventListener('visibilitychange', this.#seen);
  }

  /** Takes whether the song plays now. May be told the same again. */
  follow(playing: boolean) {
    if (playing === this.#playing) return;
    this.#playing = playing;
    clearTimeout(this.#timer);
    if (playing) { this.#wanted = true; void this.#hold(); } else this.#timer = setTimeout(() => this.#letGo(), AWAKE_AFTER);
  }

  /** Leaves the screen to the device again, for good. */
  close() {
    clearTimeout(this.#timer);
    this.page.removeEventListener('visibilitychange', this.#seen);
    this.#letGo();
  }

  /** The browser lets go whenever the page is out of sight, so it is asked again once it is back. */
  #seen = () => { void this.#hold(); };

  async #hold() {
    if (!this.#wanted || this.#lock || this.#asking || this.page.visibilityState !== 'visible') return;
    this.#asking = true;
    try {
      const lock = await this.ask();
      this.#lock = lock;
      lock?.addEventListener('release', () => { if (this.#lock === lock) this.#lock = undefined; });
    } catch { /* refused, as with a low battery or inside a page that does not allow it */ } finally { this.#asking = false; }
    if (!this.#wanted) this.#letGo(); // it came too late
  }

  #letGo() {
    this.#wanted = false;
    const lock = this.#lock;
    this.#lock = undefined;
    void lock?.release().catch(() => { /* it had ended */ });
  }
}

/** Keeps the screen on for the song while the component shows (see ScreenAwake). */
export function useScreenAwake({ transport }: Engine) {
  useEffect(() => {
    const awake = new ScreenAwake(), tell = () => awake.follow(transport.playing), stop = transport.subscribe(tell);
    tell();
    return () => { stop(); awake.close(); };
  }, [transport]);
}
