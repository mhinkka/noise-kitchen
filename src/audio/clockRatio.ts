// Clock division and multiplication, without any audio: fed the rising edges of an input clock, it
// works out the gate edges of an output running at a ratio of that clock. Used by the DIV module.

/** Every ratio, slowest first: divisions (÷16 to ÷2), the clock itself, and multiplications (×2 to ×16). */
export const RATIOS = [1 / 16, 1 / 8, 1 / 7, 1 / 6, 1 / 5, 1 / 4, 1 / 3, 1 / 2, 1, 2, 3, 4, 5, 6, 7, 8, 16];

/** A ratio as the panel shows it: ×3, ÷4. */
export const ratioLabel = (r: number) => (r >= 1 ? '×' + r : '÷' + Math.round(1 / r));

/** One gate edge of the output: high (on) or low at audio-clock time t. */
export interface GateEdge { t: number; on: boolean; quiet?: true }

/** Clock periods outside these are not a running clock, in seconds: faster is a glitch, slower a stop. */
const MIN_PERIOD = 0.002, MAX_PERIOD = 8;
/** Gate length while the clock's period is not known yet (its first edge), in seconds. */
const FIRST = 0.005;
/** Shortest gate, so a gate is never too short to be seen, in seconds. */
const MIN_GATE = 0.001;

/**
 * One output at one ratio. Its gates are half their period long. A division counts input clocks and
 * starts a gate on the first of every n; a multiplication measures the time between input clocks and
 * spreads n gates across it, starting again on each clock so it never drifts. Edges are queued with
 * their times and handed out by due(), a little ahead of when they happen, so a change of tempo or a
 * reset can still drop those not handed out yet.
 */
export class ClockRatio {
  /** The ratio of the output to the input clock; takes effect at the next clock. */
  ratio = 1;
  private period = 0;
  private lastClock = -Infinity;
  private count = 0;
  private queue: GateEdge[] = [];
  /** Whether the last edge handed out raised the output. */
  private high = false;
  private quiet = false;

  /** The input clock's period, in seconds, or 0 while it is not known. */
  clockPeriod() { return this.period; }

  /** A rising edge of the input clock at time t. quiet: it is only counted, and so are the gates it starts. */
  clock(t: number, quiet = false) {
    this.quiet = quiet;
    const gap = t - this.lastClock;
    this.lastClock = t;
    if (gap >= MIN_PERIOD && gap <= MAX_PERIOD) this.period = gap;
    else if (gap > MAX_PERIOD) this.period = 0; // the clock had stopped: its tempo is not known any more
    else if (gap < MIN_PERIOD) return; // a glitch, not a clock
    const r = this.ratio;
    if (r >= 1) {
      this.restart(t);
      const dur = this.period / r;
      if (!(dur > 0)) { this.gate(t, FIRST); return; }
      for (let k = 0; k < r; k++) this.gate(t + k * dur, dur / 2);
      return;
    }
    const n = Math.round(1 / r);
    if (this.count++ % n !== 0) return;
    this.restart(t);
    this.gate(t, this.period > 0 ? (n * this.period) / 2 : FIRST);
  }

  /** Back to the start of a division at time t: the next clock starts a gate on every output. Pending gates are dropped. */
  reset(t: number) {
    this.count = 0;
    this.restart(t);
  }

  /** Hands out the queued edges before time `until`, in order, and forgets them. */
  due(until: number): GateEdge[] {
    let i = 0;
    while (i < this.queue.length && this.queue[i].t < until) i++;
    const out = this.queue.splice(0, i);
    if (out.length) this.high = out[out.length - 1].on;
    return out;
  }

  /**
   * Drops the gates not handed out yet, before new ones from time t. The end of a gate already started
   * is kept if it comes by t; otherwise the gate ends at t, so the output never stays high.
   */
  private restart(t: number) {
    this.queue = this.queue.filter(e => !e.on && e.t <= t);
    if (this.high && this.queue.length === 0) this.queue.push({ t, on: false });
  }

  private gate(t: number, len: number) {
    this.queue.push({ t, on: true, ...(this.quiet && { quiet: true }) }, { t: t + Math.max(MIN_GATE, len), on: false });
  }
}
