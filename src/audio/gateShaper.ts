// What GATE does with a gate: when the one it sends rises and falls. Kept apart from the module so that it can be tested.

/** What decides how long the gate sent is: that of the one that came, Length, or both together. */
export const KEEP = 0, SET = 1, ADD = 2;

/** The knobs of GATE: seconds, and one of the modes above. */
export interface GateSettings { delay: number; length: number; mode: number }

/** The gate sent rises or falls at time t. quiet: it is one left out, which only what counts hears of (see AudioModule.quietly). */
export interface GateEdge { t: number; on: boolean; quiet?: boolean }

/** The shortest gate sent, in seconds. */
const SHORTEST = 0.001;

/** Turns gates into others, later or of another length. Its edges wait here until they are nearly due, as a new gate may still change them. */
export class GateShaper {
  private waiting: GateEdge[] = [];
  /** The gate sent last: when it rises, by how much it is late, and whether it still waits for the end of the one that came. */
  private last = { t: 0, delay: 0, open: false };

  /** A gate came at time t. One that is still up when the next rises goes on into it. */
  rise(t: number, { delay, length, mode }: GateSettings, quiet = false) {
    const at = t + delay;
    if (quiet) { this.wait({ t: at, on: true, quiet }); return; }
    this.waiting = this.waiting.filter(e => e.t < at || e.quiet);
    this.wait({ t: at, on: true });
    const set = Math.round(mode) === SET;
    if (set) this.wait({ t: at + Math.max(SHORTEST, length), on: false });
    this.last = { t: at, delay, open: !set };
  }

  /** The gate that came ended at time t. */
  fall(t: number, { length, mode }: GateSettings) {
    if (!this.last.open) return;
    this.last.open = false;
    this.wait({ t: Math.max(this.last.t + SHORTEST, t + this.last.delay + (Math.round(mode) === ADD ? length : 0)), on: false });
  }

  /** The edges due before a time, in order. They are gone from here then. */
  take(until: number): GateEdge[] {
    const due = this.waiting.filter(e => e.t < until);
    if (due.length) this.waiting = this.waiting.filter(e => e.t >= until);
    return due;
  }

  private wait(e: GateEdge) { this.waiting = [...this.waiting, e].sort((a, b) => a.t - b.t); }
}
