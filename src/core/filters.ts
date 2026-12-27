// Filters of the second order for whole sounds, as measuring loudness (loudness.ts) and cutting sounds out of a recording (analysis/aloneHeard.ts) need them.

/** A filter of the second order: out = b0·in + b1·in₁ + b2·in₂ − a1·out₁ − a2·out₂. */
export interface Biquad { b0: number; b1: number; b2: number; a1: number; a2: number }

/** What passes below (or with `high`, above) a frequency, 12 dB an octave. */
export function pass(rate: number, freq: number, high = false): Biquad {
  const k = Math.tan(Math.PI * freq / rate), a0 = 1 + k * Math.SQRT2 + k * k, b0 = (high ? 1 : k * k) / a0;
  return { b0, b1: high ? -2 * b0 : 2 * b0, b2: b0, a1: 2 * (k * k - 1) / a0, a2: (1 - k * Math.SQRT2 + k * k) / a0 };
}

/** A signal through a filter. */
export function filtered(x: Float32Array, { b0, b1, b2, a1, a2 }: Biquad): Float32Array {
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v;
    y[i] = v;
  }
  return y;
}
