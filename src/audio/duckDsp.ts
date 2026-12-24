// Processor of the ducking between tracks (core/ducking.ts). Self-contained: its source is also loaded alone into an AudioWorklet.

/**
 * Listens to one track and tells how much softer another is to be: its only output is that gain less 1, to be added to a gain of 1. Sound
 * below −36 dB does nothing, from −18 dB up it ducks all of Depth, and softer hits duck less. It goes down within a few milliseconds, stays
 * while the sound lasts, and is nearly back after Release. With Low only what is below about 80 Hz counts.
 */
export class DuckDsp {
  /** Settings: dB, seconds, and 0 or 1. */
  p = { depth: 9, release: 0.2, low: 0 };
  /** After this long in silence, back at rest, nothing more comes out. */
  readonly ringsOut = 0.1;
  private readonly sr: number;
  /** The peak held, for how many samples more, and the reduction now in dB. */
  private peak = 0;
  private hold = 0;
  private gr = 0;
  /** The state of the two filters in a row, two numbers each. */
  private readonly z = new Float64Array(4);
  private readonly c: readonly number[];

  constructor(sampleRate: number) {
    this.sr = sampleRate;
    const w = (2 * Math.PI * 80) / sampleRate, alpha = Math.sin(w) / Math.SQRT2, cos = Math.cos(w), a0 = 1 + alpha;
    this.c = [(1 - cos) / 2 / a0, (1 - cos) / a0, (-2 * cos) / a0, (1 - alpha) / a0];
  }

  clear() { this.peak = this.hold = this.gr = 0; this.z.fill(0); }

  process(ins: ArrayLike<Float32Array>, out: Float32Array) {
    const x = ins[0], { depth, release, low } = this.p, z = this.z, [b0, b1, a1, a2] = this.c;
    // Held over the longest wave of a low drum, so that the gain does not follow the wave itself
    const held = Math.round(this.sr * 0.02), fall = Math.exp(-1 / (this.sr * 0.01));
    const down = 1 - Math.exp(-1 / (this.sr * 0.002)), up = 1 - Math.exp(-3 / (this.sr * Math.max(0.01, release)));
    for (let i = 0; i < out.length; i++) {
      let v = x ? x[i] : 0;
      if (low >= 0.5) {
        for (let k = 0; k < 4; k += 2) {
          const y = b0 * v + z[k];
          z[k] = b1 * v - a1 * y + z[k + 1];
          z[k + 1] = b0 * v - a2 * y;
          v = y;
        }
      }
      v = Math.abs(v);
      if (v >= this.peak) { this.peak = v; this.hold = held; } else if (this.hold > 0) this.hold--; else this.peak = Math.max(v, this.peak * fall);
      const target = depth * Math.min(1, Math.max(0, (20 * Math.log10(this.peak + 1e-9) + 36) / 18));
      this.gr += (target - this.gr) * (target > this.gr ? down : up);
      out[i] = 10 ** (-this.gr / 20) - 1;
    }
    if (this.gr < 1e-4) this.gr = 0;
    if (this.peak < 1e-9) this.peak = 0;
    for (let k = 0; k < 4; k++) if (Math.abs(z[k]) < 1e-15) z[k] = 0;
  }
}
