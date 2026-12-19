// Notices when the audio stops advancing while it should be running: what happens when code in a
// SCRIPT module (or a module library) loops forever and blocks the audio thread. The page itself
// keeps working, so the app can bypass the scripts and ask for a reload (see App.tsx).

/** How often the audio clock is read, in ms. */
const CHECK_MS = 1000;
/** Readings in a row without the clock moving before the audio counts as stalled. */
const STRIKES = 3;

/**
 * Watches the audio clock; calls onStall once each time it stops moving while the audio is running and
 * the page is shown. clock gives the audio context now, which a restart of the audio may replace.
 */
export class StallWatch {
  private last = -1;
  private still = 0;
  private readonly timer: ReturnType<typeof setInterval>;

  constructor(private readonly clock: () => BaseAudioContext, private readonly onStall: () => void) {
    this.timer = setInterval(() => this.check(), CHECK_MS);
  }

  /** Stops watching. */
  stop() { clearInterval(this.timer); }

  private check() {
    const ctx = this.clock(), t = ctx.currentTime;
    const running = (ctx as AudioContext).state === 'running' && document.visibilityState === 'visible';
    if (!running || t !== this.last) { this.last = t; this.still = 0; return; }
    if (++this.still === STRIKES) this.onStall();
  }
}
