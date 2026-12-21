// The tempo of taps on a button.
import { clamp } from './params';
import { MAX_BPM, MIN_BPM } from './song';

/** A longer pause than this starts over, in ms: slower than any tempo the app has. */
const PAUSE = 60_000 / MIN_BPM + 200;
/** How many taps it takes, and how many of the latest count. */
const ENOUGH = 4, KEPT = 8;

/** Counts taps. */
export class TapTempo {
  private taps: number[] = [];

  /** A tap at a time in ms. Returns the tempo in beats per minute once there are enough. */
  tap(now: number): number | undefined {
    const last = this.taps[this.taps.length - 1];
    if (last !== undefined && now - last > PAUSE) this.taps = [];
    this.taps = [...this.taps, now].slice(-KEPT);
    const n = this.taps.length;
    return n < ENOUGH ? undefined : clamp(Math.round(60_000 * (n - 1) / (now - this.taps[0])), MIN_BPM, MAX_BPM);
  }
}
