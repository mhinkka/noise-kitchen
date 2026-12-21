// Whether the welcome dialog is still to be shown by itself: once, to someone who opens the app for the first time.

/** Where that is remembered: localStorage in the app. */
export type WelcomeStorage = Pick<Storage, 'getItem' | 'setItem'>;

const KEY = 'modsynth.welcome.v1';

/** Remembers whether the welcome was due, and whether it was seen. */
export class WelcomeState {
  constructor(private readonly storage: () => WelcomeStorage = () => localStorage) {}

  /**
   * Whether to show it now. newHere: nothing of the user's was found in this browser. busy: the page opens something
   * else, such as a share link; the welcome then waits for the next visit. It is due until it has been closed.
   */
  due(newHere: boolean, busy = false): boolean {
    let state = this.read();
    if (state === null && newHere) this.write(state = 'due');
    return state === 'due' && !busy;
  }

  /** To be called once it has been closed. */
  seen() { this.write('seen'); }

  private read(): string | null {
    try { return this.storage().getItem(KEY); } catch { return null; }
  }
  private write(state: 'due' | 'seen') {
    try { this.storage().setItem(KEY, state); } catch { /* storage unavailable: it shows at every visit */ }
  }
}
