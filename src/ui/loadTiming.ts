// When to time how much of the computer the sound takes. Timing renders the song in audio contexts of its own, each with a thread and memory,
// which a tablet has little of: while the assistant changes the song, one instrument after another, it waits, and is then done once.
import { whenVisible } from './whenVisible';

/** Says when the song may be timed. Whoever changes it step by step holds it meanwhile. */
class LoadTiming {
  #held = false;
  #waiting: (() => void)[] = [];

  /** Holds the timing, or lets it go on. */
  hold(on: boolean) {
    this.#held = on;
    if (!on) for (const go of this.#waiting.splice(0)) go();
  }

  /** Resolves once nothing holds it and the page is in sight. Ask then whether the timing is still wanted. */
  async ready(): Promise<void> {
    while (this.#held) await new Promise<void>(go => this.#waiting.push(go));
    await whenVisible();
  }
}

/** The one of the app. */
export const loadTiming = new LoadTiming();
