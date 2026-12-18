// Keeping the sound in time with the hands. The browser plays audio through an output buffer between
// the audio being computed and it reaching the speakers. On some tablets that buffer grows while the
// page stays open (each time the device falls behind, the browser adds room so it will not happen
// again, and never gives it back), so after a while keys and knobs are heard late, though scopes, which
// read the sound as it is computed, still react at once. This watches the delay between what is
// computed and what is heard, and restarts the output when it has grown well beyond where it started:
// a short gap in the sound, after which the browser starts again with a small buffer.

/** How often the delay is read, in ms. */
const CHECK_MS = 2000;
/** Growth above the best delay seen that counts as lagging, in seconds: well past normal jitter. */
const MARGIN = 0.12;
/** Readings in a row that must be over the line before restarting, so one slow moment never triggers it. */
const STRIKES = 3;
/** Readings ignored after a start or restart, while the output settles. */
const WARMUP = 2;

/** What the watch decides after a reading. */
export type DelayVerdict = 'ok' | 'restart';

/**
 * The decision part, without any audio: fed one delay reading at a time, it learns the best delay the
 * output has had since it (re)started and says when the delay has stayed well above it. After a
 * restart it learns afresh, so on a device whose output is slow anyway it settles on that and does not
 * restart again and again.
 */
export class DelayWatch {
  private best = Infinity;
  private strikes = 0;
  private skip = WARMUP;

  /** The best (lowest) delay seen since the last restart, in seconds, or null before any. */
  get baseline(): number | null { return Number.isFinite(this.best) ? this.best : null; }

  /** Takes one reading, in seconds. */
  read(delay: number): DelayVerdict {
    if (this.skip > 0) { this.skip--; return 'ok'; }
    if (delay < this.best) this.best = delay;
    this.strikes = delay > this.best + MARGIN ? this.strikes + 1 : 0;
    if (this.strikes < STRIKES) return 'ok';
    this.restarted();
    return 'restart';
  }

  /** Starts learning afresh, after the output was restarted for any reason. */
  restarted() {
    this.best = Infinity;
    this.strikes = 0;
    this.skip = WARMUP;
  }
}

/**
 * How far behind the computed sound the speakers are, in seconds, or null if the browser cannot tell.
 * getOutputTimestamp says which moment of the audio clock is leaving the speakers; the gap to the
 * clock's current time is the whole delay, output buffer included.
 */
export function outputDelayOf(ctx: AudioContext): number | null {
  const ts = typeof ctx.getOutputTimestamp === 'function' ? ctx.getOutputTimestamp() : undefined;
  if (ts?.contextTime && ts.performanceTime) {
    const heard = ts.contextTime + (performance.now() - ts.performanceTime) / 1000;
    return Math.max(0, ctx.currentTime - heard);
  }
  // Older browsers: what the context reports about its own buffering, if anything
  const reported = (ctx.outputLatency || 0) + (ctx.baseLatency || 0);
  return reported > 0 ? reported : null;
}

/** A restart of the output: how long the delay was before it. */
export interface DelayRestart { delay: number }

/** Watches a live audio context's output delay and restarts the output when it has grown. */
export class OutputDelay {
  /** Whether it restarts the output by itself; when false it only measures. */
  auto = true;
  /** The latest reading, in seconds, or null if the browser cannot tell. */
  current: number | null = null;
  private readonly watch = new DelayWatch();
  private readonly listeners = new Set<(r: DelayRestart) => void>();
  private busy = false;

  /** Starts watching ctx. canRestart says whether the output may be restarted now (audio on, page visible). */
  constructor(private readonly ctx: AudioContext, private readonly canRestart: () => boolean) {
    window.setInterval(() => this.check(), CHECK_MS);
    // A suspended or hidden page starts its output again from scratch: learn the delay anew
    ctx.addEventListener('statechange', () => { if (ctx.state === 'running') this.watch.restarted(); });
  }

  /** The best delay seen since the output last started, in seconds, or null. */
  get baseline() { return this.watch.baseline; }

  /** Calls cb after each automatic restart. Returns a function that stops listening. */
  onRestart(cb: (r: DelayRestart) => void) {
    this.listeners.add(cb);
    return () => { this.listeners.delete(cb); };
  }

  /**
   * Restarts the output now: suspends the audio context and resumes it, which makes the browser open
   * its output afresh. The sound stops for a moment; everything else carries on where it was.
   */
  async restart() {
    if (this.busy || this.ctx.state !== 'running') return;
    this.busy = true;
    try {
      await this.ctx.suspend();
      await this.ctx.resume();
    } catch { /* the browser refused: try again next time */ }
    this.busy = false;
    this.watch.restarted();
  }

  private check() {
    if (this.busy || this.ctx.state !== 'running' || document.visibilityState !== 'visible') return;
    const delay = outputDelayOf(this.ctx);
    this.current = delay;
    if (delay === null || this.watch.read(delay) !== 'restart' || !this.auto || !this.canRestart()) return;
    void this.restart().then(() => this.listeners.forEach(l => l({ delay })));
  }
}
