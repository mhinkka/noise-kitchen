// The curve that ADSR schedules, kept in numbers: a new gate can start from the exact level, and the panel can show where the envelope is.
// Notes are scheduled a little ahead of time, several of them when they are short, so it keeps every stretch until its time has passed.

/** Peak level in volts. The attack aims past it at OVERSHOOT for an analog-style curve. */
export const PEAK = 10, OVERSHOOT = 12;
/** A decay or release this many times its length is over: the level is then 78 dB down, below anything that is heard. */
const FADED = 3;
/** A release is shown for this many times its length. */
const SHOWN = 2;

/** Where a sounding envelope is: its stage and the seconds since that stage's gate edge. */
export interface EnvPosition { stage: 'held' | 'released'; t: number }

/** A key held from `at`: the level it starts from, its attack and decay in seconds, its sustain in volts, and the time constant of the attack. */
interface Held { at: number; v0: number; A: number; D: number; S: number; tc: number }
/** A key let go at `at`: the level then, and the release in seconds. */
interface Released { at: number; v: number; R: number }

const isHeld = (s: Held | Released): s is Held => 'A' in s;

/** The curve of one voice. */
export class AdsrCurve {
  /** What is scheduled, in order. */
  private stretches: (Held | Released)[] = [];

  private get last() { return this.stretches[this.stretches.length - 1]; }
  private stretchAt(t: number) { let s; for (const x of this.stretches) if (x.at <= t) s = x; return s; }

  /** The level at time t, in volts. */
  valueAt(t: number): number {
    const s = this.stretchAt(t);
    if (!s) return 0;
    const dt = t - s.at;
    if (!isHeld(s)) return s.v * Math.exp((-dt * 3) / s.R);
    return dt < s.A ? OVERSHOOT - (OVERSHOOT - s.v0) * Math.exp(-dt / s.tc) : s.S + (PEAK - s.S) * Math.exp((-(dt - s.A) * 3) / s.D);
  }

  /** Where it is at time t, or null when it is idle: no note yet, or a release that has died away. */
  positionAt(t: number): EnvPosition | null {
    const s = this.stretchAt(t);
    if (!s) return null;
    if (isHeld(s)) return { stage: 'held', t: t - s.at };
    return t - s.at < s.R * SHOWN ? { stage: 'released', t: t - s.at } : null;
  }

  /** Whether nothing is heard from time t on, and no note is due. */
  idleAt(t: number): boolean {
    const s = this.last;
    if (!s) return true;
    if (t < s.at) return false;
    return isHeld(s) ? s.S === 0 && t > s.at + s.A + s.D * FADED : t > s.at + s.R * FADED;
  }

  /** A key goes down at time t; whatever was scheduled from then on is no more. A, D: in seconds; S: in volts. */
  attack(t: number, A: number, D: number, S: number): Held {
    const v0 = Math.min(PEAK - 0.1, this.valueAt(t));
    this.stretches = this.stretches.filter(s => s.at < t);
    const held = { at: t, v0, A, D, S, tc: A / Math.log((OVERSHOOT - v0) / (OVERSHOOT - PEAK)) };
    this.stretches.push(held);
    return held;
  }

  /** The key is let go at time t; null if none is down. */
  release(t: number, R: number): Released | null {
    if (!this.last || !isHeld(this.last)) return null;
    const released = { at: t, v: this.valueAt(t), R };
    this.stretches = this.stretches.filter(s => s.at < t);
    this.stretches.push(released);
    return released;
  }

  /** Forgets what is over by time t. */
  forget(t: number) { while (this.stretches.length > 1 && this.stretches[1].at <= t) this.stretches.shift(); }
}
