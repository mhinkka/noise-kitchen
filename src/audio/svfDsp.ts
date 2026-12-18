// Processor of SVF, a multimode state-variable filter. Self-contained: its source is also loaded alone into an AudioWorklet.

/**
 * A 12 dB/octave state-variable filter (trapezoidal, after Andrew Simper's design) with low-pass,
 * band-pass, high-pass and notch outputs at once. Resonance goes up to self-oscillation, where the
 * filter rings as a sine at the cutoff frequency; a soft limit on its band-pass state keeps that
 * oscillation at about ±5 V. Cutoff follows V/Oct exactly (1 V per octave) and the Cut CV input
 * scaled by its attenuverter.
 * Input channels: 0 In, 1 V/Oct, 2 Cut CV, 3 Res CV. Output channels: LP, BP, then HP and Notch.
 */
export class SvfDsp {
  /** Settings: the knobs. */
  p = { cutoff: 1000, res: 0.2, cv: 0 };
  private readonly sr: number;
  private ic1 = 0;
  private ic2 = 0;
  private seed = 0x6d2b79f5;
  /** Strength of the soft limit; sets the level of self-oscillation. */
  limit = 0.2;

  constructor(sampleRate: number) { this.sr = sampleRate; }

  clear() { this.ic1 = this.ic2 = 0; }

  process(ins: ArrayLike<Float32Array>, lp: Float32Array, bp: Float32Array, more: Float32Array[]) {
    const P = this.p, x = ins[0], voct = ins[1], cut = ins[2], resIn = ins[3];
    const hp = more[0], notch = more[1];
    const top = 0.45 * this.sr, piSr = Math.PI / this.sr, LIMIT = this.limit;
    let ic1 = this.ic1, ic2 = this.ic2;
    for (let s = 0; s < lp.length; s++) {
      const oct = (voct ? voct[s] : 0) + (cut ? cut[s] : 0) * P.cv;
      let fc = P.cutoff * Math.pow(2, oct);
      fc = fc < 10 ? 10 : fc > top ? top : fc;
      const g = Math.tan(fc * piSr);
      let r = P.res + (resIn ? resIn[s] : 0) / 10;
      r = r < 0 ? 0 : r > 1 ? 1 : r;
      // Damping: falls as (1 − Res)² so the top of the knob gives long rings, and goes just below zero
      // over the last 3%, where the filter starts to oscillate on its own
      const k = 2 * (1 - r) * (1 - r) - (r > 0.97 ? (r - 0.97) : 0);
      // A trace of noise lets self-oscillation start with nothing patched
      let n = this.seed;
      n ^= n << 13; n ^= n >>> 17; n ^= n << 5;
      this.seed = n >>> 0;
      const v0 = (x ? x[s] : 0) / 5 + (this.seed / 4294967296 - 0.5) * 1e-5;
      const a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2;
      const v3 = v0 - ic2;
      const v1 = a1 * ic1 + a2 * v3;
      const v2 = ic2 + a2 * ic1 + a3 * v3;
      ic1 = 2 * v1 - ic1;
      ic2 = 2 * v2 - ic2;
      // Soft limit, scaled by g so it acts per unit of time: self-oscillation settles at the same level at any cutoff
      ic1 = ic1 / Math.sqrt(1 + LIMIT * g * ic1 * ic1);
      if (!(Math.abs(ic2) < 50)) ic2 = 0; // recovers from any blow-up
      const high = v0 - k * v1 - v2;
      lp[s] = 5 * v2;
      bp[s] = 5 * v1;
      if (hp) hp[s] = 5 * high;
      if (notch) notch[s] = 5 * (v2 + high);
    }
    this.ic1 = Math.abs(ic1) < 1e-20 ? 0 : ic1;
    this.ic2 = Math.abs(ic2) < 1e-20 ? 0 : ic2;
  }
}
