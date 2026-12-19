// Sample rates for fresh audio outputs. Safari on iPad plays a page's audio through a shared output for
// each sample rate, and once such an output has fallen behind (after the device was locked, say) it stays
// behind for as long as iOS keeps it, even across page reloads. A restart can only leave that delay behind
// by moving to a sample rate not used lately. So each restart takes the next rate in a long rotation,
// remembered in the browser, and the app starts at the rate it used last.

/** The rotation: 48 kHz, 44.1 kHz, then every 100 Hz between them. All sound the same. */
export const RATES: readonly number[] = [48000, 44100, ...Array.from({ length: 38 }, (_, i) => 47900 - i * 100)];

const KEY = 'modsynth.audioRate.v1';

/** Where the rotation is kept between visits (localStorage in the app). */
export interface RateStore { getItem(key: string): string | null; setItem(key: string, value: string): void }

/** The rotation of sample rates, remembered in store. */
export class RateRotation {
  constructor(private readonly store: RateStore | null = RateRotation.browserStore()) {}

  /** The rate the audio last started at, to start at again, or undefined to use the device's own rate. */
  current(): number | undefined {
    const i = this.index();
    return i === null ? undefined : RATES[i];
  }

  /** Moves on to the next rate in the rotation other than from (the rate being left), remembers it, and returns it. */
  next(from?: number): number {
    const i = this.index();
    let n = i === null ? 0 : (i + 1) % RATES.length;
    if (RATES[n] === from) n = (n + 1) % RATES.length;
    try { this.store?.setItem(KEY, String(n)); } catch { /* storage unavailable: the rotation starts over next visit */ }
    return RATES[n];
  }

  private index(): number | null {
    let raw: string | null = null;
    try { raw = this.store?.getItem(KEY) ?? null; } catch { /* storage unavailable */ }
    const i = raw === null ? NaN : Number(raw);
    return Number.isInteger(i) && i >= 0 && i < RATES.length ? i : null;
  }

  private static browserStore(): RateStore | null {
    try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
  }
}
