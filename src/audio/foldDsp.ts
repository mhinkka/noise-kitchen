// Processor of FOLD, a wavefolder, distortion and bitcrusher. Self-contained: its source is also loaded alone into an AudioWorklet.

/**
 * Four stages in a row. Fold: the signal (plus Bias) is amplified and reflected back each time it
 * passes ±5 V, adding bright overtones; at 0 it passes unchanged. Drive: tanh saturation, from clean
 * to fuzz, at the same level. Bits: rounds the voltage to fewer steps. Rate: holds each value for
 * longer, as a lower sample rate would. A DC blocker removes the offset Bias leaves behind.
 * Input channels: 0 In, 1 Fold CV (10 V moves Fold across its range, times CV amount). Output: Out.
 */
export class FoldDsp {
  /** Settings: the knobs. */
  p = { fold: 0, bias: 0, drive: 0, bits: 16, rate: 48000, cvamt: 0.5 };
  private readonly sr: number;
  private acc = 1;
  private held = 0;
  private dcX = 0;
  private dcY = 0;

  constructor(sampleRate: number) { this.sr = sampleRate; }

  clear() { this.held = this.dcX = this.dcY = 0; }

  process(ins: ArrayLike<Float32Array>, out: Float32Array) {
    const x = ins[0], cv = ins[1], P = this.p;
    const d = 1 + 24 * P.drive * P.drive, norm = Math.tanh(d);
    const bits = Math.round(P.bits), levels = 2 ** (bits - 1);
    const step = P.rate >= this.sr ? 1 : P.rate / this.sr;
    const dcR = 1 - (2 * Math.PI * 10) / this.sr;
    let acc = this.acc, held = this.held, dcX = this.dcX, dcY = this.dcY;
    for (let s = 0; s < out.length; s++) {
      const amt = Math.max(0, Math.min(1, P.fold + (cv ? cv[s] / 10 : 0) * P.cvamt));
      let u = ((x ? x[s] : 0) + P.bias * 5) / 5 * (1 + 9 * amt);
      // Reflect into −1…1
      let z = (u + 1) % 4;
      if (z < 0) z += 4;
      u = z < 2 ? z - 1 : 3 - z;
      if (P.drive > 0) u = Math.tanh(d * u) / norm;
      if (bits < 16) u = Math.round(u * levels) / levels;
      acc += step;
      if (acc >= 1) { acc -= 1; held = u; }
      // DC blocker
      const y = held * 5;
      dcY = y - dcX + dcR * dcY;
      dcX = y;
      out[s] = dcY;
    }
    this.acc = acc; this.held = held; this.dcX = dcX; this.dcY = Math.abs(dcY) < 1e-12 ? 0 : dcY;
  }
}
