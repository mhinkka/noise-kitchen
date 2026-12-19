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
//
// On an iPad or iPhone, the sound can also come back late after the device was locked or another app
// opened, and only audio at a sample rate not used lately leaves that delay behind (see rateRotation.ts).
// That delay comes about as iOS starts the sound again, which can be a while after the page is shown
// (at the first touch, say), and the clocks do not show it. So there, once the page was away for a while,
// the audio is restarted by itself after it has been running again for a moment.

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

/** Why the audio was restarted: the sound lagged, the page came back (iPad), or the button. */
export type RestartReason = 'lag' | 'wake' | 'hand';

/** An automatic restart: why, and for a lag, how long the delay was (seconds). */
export interface DelayRestart { reason: 'lag' | 'wake'; delay: number | null }

/** Hidden longer than this, in seconds, an iPad or iPhone restarts the audio when it is back. */
const AWAY = 3;
/** How long the audio must have run again after the page came back before that restart, in ms. */
const SETTLE_MS = 2000;
/** How often the audio is looked at while waiting to restart after the page came back, in ms. */
const POLL_MS = 250;

/** A restart that happened, for the audio details in Settings. */
export interface RestartRecord {
  /** When, by Date.now(). */
  at: number;
  /** Why. */
  reason: RestartReason;
  /** The delay that set off a restart for lag, in seconds. */
  delay: number | null;
  /** The sample rates before and after. */
  from: number;
  to: number;
}

/** What the watch knows now, for the audio details in Settings. Times in seconds. */
export interface DelayReport {
  state: string;
  sampleRate: number;
  /** What the context says about its own buffering, if anything. */
  baseLatency: number | null;
  outputLatency: number | null;
  /** The delay from the speakers' timestamp, as the browser reports it (Safari: about 0). */
  told: number | null;
  /** The delay added since the start, from the drift between the audio and page clocks. */
  drift: number | null;
  /** Which of the two the watch went by at the last check. */
  method: 'speakers' | 'clocks' | null;
  /** The delay the watch went by, and the best since the output started. */
  current: number | null;
  baseline: number | null;
  /** How fast the audio clock ran against the page's clock over the last check: 1 when sound flows. */
  clockRate: number | null;
  /** A restart waiting for the next touch, or null. */
  pending: DelayRestart | null;
  /** Waiting for the audio to run a moment after the page came back, to restart it (iPad, iPhone). */
  waking: boolean;
  /** Whether it restarts by itself (Keep the sound in time). */
  auto: boolean;
  /** The latest restarts, newest first. */
  restarts: RestartRecord[];
}

/** How many restarts the report keeps. */
const KEPT = 6;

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
  /** The readings of the last check, for report(). */
  private last: Pick<DelayReport, 'told' | 'drift' | 'method' | 'current' | 'clockRate'> =
    { told: null, drift: null, method: null, current: null, clockRate: null };
  /** The clocks at the last check (page, audio), to see how fast the audio clock runs. */
  private clocks: { wall: number; audio: number } | null = null;
  private readonly restarts: RestartRecord[] = [];
  /** When the page was hidden, by the page clock in ms, or null while shown. */
  private hiddenAt: number | null = null;
  /** After the page came back: how long the audio has run since, in ms, or null when not waiting to restart. */
  private settled: number | null = null;
  private settleTimer = 0;

  /**
   * Starts watching host's audio. canRestart says whether the audio may be restarted now (sound on,
   * nothing recording); wakeRestart, whether to restart once the audio runs again after the page was away (iPad, iPhone).
   */
  constructor(private readonly host: DelayHost, private readonly canRestart: () => boolean, wakeRestart = false) {
    window.setInterval(() => this.check(), CHECK_MS);
    if (wakeRestart) document.addEventListener('visibilitychange', () => this.visibility(document.visibilityState, performance.now()));
  }

  /**
   * The page was hidden or shown at now (ms). Back after a while, it waits for the audio to have run
   * SETTLE_MS (iOS may start it only at the first touch), then restarts it by itself, as the Restart
   * audio now button does: a restart at once, or at the touch, would come before iOS has made the delay.
   */
  visibility(state: DocumentVisibilityState, now: number) {
    if (state === 'hidden') { if (this.hiddenAt === null) this.hiddenAt = now; return; }
    const away = this.hiddenAt === null ? 0 : (now - this.hiddenAt) / 1000;
    this.hiddenAt = null;
    if (away <= AWAY || !this.auto) return;
    this.settled = 0;
    if (!this.settleTimer) this.settleTimer = window.setInterval(() => this.settle(), POLL_MS);
  }

  /** While waiting after the page came back: counts how long the audio has run, and restarts it once settled. */
  private settle() {
    if (this.settled === null || !this.auto) { this.stopSettling(); return; }
    const running = this.host.ctx.state === 'running' && document.visibilityState === 'visible';
    this.settled = running ? this.settled + POLL_MS : 0;
    if (this.settled < SETTLE_MS) return;
    this.stopSettling();
    if (!this.canRestart()) return; // sound off or recording: leave it
    const due: DelayRestart = { reason: 'wake', delay: null };
    void this.renew(due).then(() => this.listeners.forEach(l => l(due)));
  }

  private stopSettling() {
    this.settled = null;
    clearInterval(this.settleTimer);
    this.settleTimer = 0;
  }

  /** Calls cb after each automatic restart. Returns a function that stops listening. */
  onRestart(cb: (r: DelayRestart) => void) {
    this.listeners.add(cb);
    return () => { this.listeners.delete(cb); };
  }

  /** Restarts the audio now on a fresh context: the sound stops for a moment, everything else carries on. */
  restart() { return this.renew(null); }

  /** To be called on every touch, click or key: carries out a restart found to be needed. */
  atGesture() {
    const due = this.pending;
    if (!due || !this.canRestart()) return;
    void this.renew(due).then(() => this.listeners.forEach(l => l(due)));
  }

  /** What the watch knows now, for the audio details in Settings. */
  report(): DelayReport {
    const ctx = this.host.ctx;
    const num = (v: number | undefined) => (typeof v === 'number' && v > 0 ? v : null);
    return {
      state: ctx.state, sampleRate: ctx.sampleRate,
      baseLatency: num(ctx.baseLatency), outputLatency: num(ctx.outputLatency),
      ...this.last, baseline: this.watch.baseline,
      pending: this.pending, waking: this.settled !== null, auto: this.auto, restarts: [...this.restarts],
    };
  }

  /** Builds the audio again; due: the lag that set it off, or null when asked by hand. */
  private async renew(due: DelayRestart | null) {
    if (this.busy) return;
    this.busy = true;
    this.pending = null;
    const from = this.host.ctx.sampleRate;
    try { await this.host.renew(); } catch { /* the browser refused: try again next time */ }
    this.restarts.unshift({ at: Date.now(), reason: due?.reason ?? 'hand', delay: due?.delay ?? null, from, to: this.host.ctx.sampleRate });
    this.restarts.length = Math.min(this.restarts.length, KEPT);
    this.busy = false;
    this.started();
  }

  /** The output starts afresh (a restart, a resume, the page shown again): learn its delay anew. */
  private started() {
    this.watch.restarted();
    this.drift.forget();
    this.clocks = null;
  }

  private check() {
    const ctx = this.host.ctx;
    const flowing = !this.busy && ctx.state === 'running' && document.visibilityState === 'visible';
    if (flowing && !this.flowing) this.started();
    this.flowing = flowing;
    if (!flowing) return;
    const wall = performance.now() / 1000, audio = ctx.currentTime;
    const told = outputDelayOf(ctx);
    const speakers = told !== null && told > TOLD;
    const drift = this.drift.read(wall, audio);
    const delay = speakers ? told : drift;
    const was = this.clocks;
    this.clocks = { wall, audio };
    this.last = {
      told, drift, method: speakers ? 'speakers' : 'clocks', current: delay,
      clockRate: was && wall > was.wall ? (audio - was.audio) / (wall - was.wall) : null,
    };
    if (this.watch.read(delay) === 'restart' && this.auto) this.pending = { reason: 'lag', delay };
  }
}


