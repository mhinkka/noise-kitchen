// Processor of CHORUS, a stereo chorus, flanger and phaser. Self-contained: its source is also loaded alone into an AudioWorklet.

/**
 * Three modulation effects, chosen by Mode, each swept by an internal sine LFO whose right channel
 * runs a quarter cycle behind the left for width.
 * - Chorus (0): two delayed copies, 7–30 ms, gently swept: one voice sounds like several.
 * - Flanger (1): one short delay, 0.3–8 ms, with feedback: the jet-plane comb sweep.
 * - Phaser (2): six all-pass stages swept between about 150 Hz and 4 kHz, with feedback: moving notches.
 * Mix blends the effect with the dry signal. Input channels: 0 L, 1 R (normalled to L), 2 Rate CV
 * (one octave per volt). Output channels: L, R.
 */
export class ChorusDsp {
  /** Longer than its delay lines. */
  readonly ringsOut = 0.2;
  /** Settings: the knobs, then whether R is patched. */
  p = { mode: 0, rate: 0.4, depth: 0.5, fb: 0.3, mix: 0.5, inROn: 0 };
  private readonly sr: number;
  private readonly size = 4096;
  private readonly buf = [new Float32Array(4096), new Float32Array(4096)];
  private w = 0;
  private phase = 0;
  /** All-pass memories, six per channel, and the phaser's feedback per channel. */
  private readonly ap = [new Float32Array(6), new Float32Array(6)];
  private readonly last = [0, 0];
  private readonly coef = [0, 0];

  constructor(sampleRate: number) { this.sr = sampleRate; }

  clear() {
    this.buf[0].fill(0); this.buf[1].fill(0); this.ap[0].fill(0); this.ap[1].fill(0);
    this.last[0] = this.last[1] = 0;
  }

  /** Reads channel c's delay line d samples back, with linear interpolation. */
  private tap(c: number, d: number) {
    const b = this.buf[c], m = this.size - 1;
    const pos = this.w - d, i = Math.floor(pos), f = pos - i;
    return b[i & m] * (1 - f) + b[(i + 1) & m] * f;
  }

  process(ins: ArrayLike<Float32Array>, outL: Float32Array, outR: Float32Array) {
    const P = this.p, inL = ins[0], inR = P.inROn >= 0.5 && ins[1] ? ins[1] : inL, rateCv = ins[2];
    const mode = Math.round(P.mode), depth = Math.max(0, Math.min(1, P.depth)), mix = P.mix;
    const fb = Math.max(-0.95, Math.min(0.95, P.fb));
    const rate = P.rate * 2 ** Math.max(-6, Math.min(6, rateCv ? rateCv[0] : 0));
    const inc = rate / this.sr, ms = this.sr / 1000, m = this.size - 1;
    const outs = [outL, outR];
    for (let s = 0; s < outL.length; s++) {
      this.phase += inc;
      if (this.phase >= 1) this.phase -= 1;
      const dry = [inL ? inL[s] : 0, inR ? inR[s] : 0];
      for (let c = 0; c < 2; c++) {
        const ph = this.phase + c * 0.25;
        const lfo = Math.sin(2 * Math.PI * ph);
        let wet: number;
        if (mode === 0) {
          const lfo2 = Math.sin(2 * Math.PI * (ph + 0.33));
          wet = 0.5 * (this.tap(c, (15 + 8 * depth * lfo) * ms) + this.tap(c, (20 + 9 * depth * lfo2) * ms));
          this.buf[c][this.w & m] = dry[c];
        } else if (mode === 1) {
          wet = this.tap(c, (0.3 + 7.7 * depth * (0.5 + 0.5 * lfo)) * ms);
          this.buf[c][this.w & m] = dry[c] + fb * wet;
        } else {
          // The all-pass coefficient follows the LFO, recomputed every 16 samples
          if ((s & 15) === 0) {
            const f = 150 * 2 ** (depth * 4.7 * (0.5 + 0.5 * lfo));
            const t = Math.tan((Math.PI * Math.min(f, this.sr * 0.45)) / this.sr);
            this.coef[c] = (t - 1) / (t + 1);
          }
          const a = this.coef[c], z = this.ap[c];
          let y = dry[c] + fb * this.last[c];
          for (let k = 0; k < 6; k++) {
            const o = a * y + z[k];
            z[k] = y - a * o;
            y = o;
          }
          this.last[c] = Math.abs(y) < 1e-12 ? 0 : y;
          wet = y;
        }
        outs[c][s] = dry[c] * (1 - mix) + wet * mix;
      }
      this.w = (this.w + 1) & m;
    }
  }
}
