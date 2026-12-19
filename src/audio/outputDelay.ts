// Keeping the sound in time with the hands. The browser plays audio through an output buffer between
// the audio being computed and it reaching the speakers. On some tablets the delay there grows while
// the page stays open, so after a while keys and knobs are heard late, though scopes, which read the
// sound as it is computed, still react at once. This watches that delay and, when it has grown well
// beyond where it started, builds the audio again on a fresh audio context: a short gap in the sound,
// after which the browser starts again with a small buffer. (Suspending and resuming the context is
// not enough: on an iPad the delay survives it.)
//
// Some browsers say how late the speakers are (getOutputTimestamp). Safari on iPad does not: its
// answer is 0. There the delay is read from the clocks instead: the audio clock should advance exactly
// as fast as the page's clock, and when audio piles up for the speakers, or the output drops sound and
// starts again later, the two drift apart by the delay that was added.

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

/** Below this, a timestamp-based reading means the browser is not really telling (Safari's 0), in seconds. */
const TOLD = 0.002;

/**
 * The delay added since a starting point, read from two clocks: the page's (wall, seconds) and the
 * audio context's. They advance together while sound flows to the speakers on time; the amount they
 * have drifted apart, either way, is how much later the sound is heard now than at the start.
 */
export class ClockDrift {
  private base: number | null = null;

  /** Takes the clocks as they are now as the starting point. */
  rebase(wall: number, audio: number) { this.base = wall - audio; }

  /** Forgets the starting point: the next reading sets a new one. */
  forget() { this.base = null; }

  /** The delay added since the starting point, in seconds; the first reading after forget() sets it and gives 0. */
  read(wall: number, audio: number): number {
    if (this.base === null) { this.rebase(wall, audio); return 0; }
    return Math.abs(wall - audio - this.base);
  }
}

/** An automatic restart because the sound lagged: how long the delay was. */
export interface DelayRestart { delay: number }

/** What the watch needs of the audio engine: its current context, and a way to build the audio again. */
export interface DelayHost {
  /** The live audio context now; a restart replaces it. */
  readonly ctx: AudioContext;
  /** Builds the audio again on a fresh audio context. */
  renew(): Promise<void>;
}

/**
 * Watches the live output's delay and restarts the audio when it has grown. An automatic restart waits
 * for the next touch, click or key (see atGesture): browsers only let new audio start from one, and
 * the delay only matters while someone is playing.
 */
export class OutputDelay {
  /** Whether it restarts the output by itself; when false it only measures. */
  auto = true;
  /** A lag found and waiting for the next gesture to restart, with its delay. */
  private pending: DelayRestart | null = null;
  private readonly watch = new DelayWatch();
  private readonly drift = new ClockDrift();
  private readonly listeners = new Set<(r: DelayRestart) => void>();
  private busy = false;
  /** Whether the audio was running and the page shown at the last check. */
  private flowing = false;

  /** Starts watching host's audio. canRestart says whether the audio may be restarted now (sound on, nothing recording). */
  constructor(private readonly host: DelayHost, private readonly canRestart: () => boolean) {
    window.setInterval(() => this.check(), CHECK_MS);
  }

  /** Calls cb after each automatic restart. Returns a function that stops listening. */
  onRestart(cb: (r: DelayRestart) => void) {
    this.listeners.add(cb);
    return () => { this.listeners.delete(cb); };
  }

  /** Restarts the audio now on a fresh context: the sound stops for a moment, everything else carries on. */
  async restart() {
    if (this.busy) return;
    this.busy = true;
    this.pending = null;
    try { await this.host.renew(); } catch { /* the browser refused: try again next time */ }
    this.busy = false;
    this.started();
  }

  /** To be called on every touch, click or key: carries out a restart found to be needed. */
  atGesture() {
    const due = this.pending;
    if (!due || !this.canRestart()) return;
    void this.restart().then(() => this.listeners.forEach(l => l(due)));
  }

  /** The output starts afresh (a restart, a resume, the page shown again): learn its delay anew. */
  private started() {
    this.watch.restarted();
    this.drift.forget();
  }

  private check() {
    const ctx = this.host.ctx;
    const flowing = !this.busy && ctx.state === 'running' && document.visibilityState === 'visible';
    if (flowing && !this.flowing) this.started();
    this.flowing = flowing;
    if (!flowing) return;
    const told = outputDelayOf(ctx);
    const speakers = told !== null && told > TOLD;
    const delay = speakers ? told : this.drift.read(performance.now() / 1000, ctx.currentTime);
    if (this.watch.read(delay) === 'restart' && this.auto) this.pending = { delay };
  }
}


