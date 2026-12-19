// Notices when the audio stops advancing while it should be running: what happens when code in a
// SCRIPT module (or a module library) loops forever and blocks the audio thread. The page itself
// keeps working, so the app can bypass the scripts and ask for a reload (see App.tsx).

/** How often the audio clock is read, in ms. */
const CHECK_MS = 1000;
/** Readings in a row without the clock moving before the audio counts as stalled. */
const STRIKES = 3;

/** Watches ctx's clock; calls onStall once each time it stops moving while the context is running and the page is shown. */
export class StallWatch {
  private last = -1;
  private still = 0;
  private readonly timer: ReturnType<typeof setInterval>;

  constructor(private readonly ctx: BaseAudioContext, private readonly onStall: () => void) {
    this.timer = setInterval(() => this.check(), CHECK_MS);
  }

  /** Stops watching. */
  stop() { clearInterval(this.timer); }

  private check() {
    const t = this.ctx.currentTime;
    const running = (this.ctx as AudioContext).state === 'running' && document.visibilityState === 'visible';
    if (!running || t !== this.last) { this.last = t; this.still = 0; return; }
    if (++this.still === STRIKES) this.onStall();
  }
}
