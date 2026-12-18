// Processor of COMP, a stereo compressor with a sidechain input. Self-contained: its source is also loaded alone into an AudioWorklet.

/**
 * Turns the signal down when it gets loud. Levels are measured against 5 V = 0 dB. Above Threshold,
 * each Ratio dB of input gives 1 dB of output, with a 6 dB soft knee. The gain reduction moves
 * towards its target in the Attack time and lets go in the Release time. While Sidechain is patched,
 * that signal's level sets the reduction instead, so a kick can duck a pad. Makeup adds gain after.
 * Input channels: 0 L, 1 R (normalled to L), 2 Sidechain. Output channels: L, R, then GR, the gain
 * reduction as a voltage (1 V per 2 dB, up to 10 V).
 */
export class CompDsp {
  /** Settings: the knobs, then which jacks are patched. */
  p = { thresh: -18, ratio: 4, att: 0.005, rel: 0.2, makeup: 0, inROn: 0, scOn: 0 };
  private readonly sr: number;
  private gr = 0;

  constructor(sampleRate: number) { this.sr = sampleRate; }

  clear() { this.gr = 0; }

  private coef(t: number) { return 1 - Math.exp(-1 / Math.max(1, t * this.sr)); }

  process(ins: ArrayLike<Float32Array>, outL: Float32Array, outR: Float32Array, more: Float32Array[]) {
    const P = this.p, inL = ins[0], inR = P.inROn >= 0.5 && ins[1] ? ins[1] : inL;
    const sc = P.scOn >= 0.5 && ins[2] ? ins[2] : null, grOut = more[0];
    const a = this.coef(P.att), r = this.coef(P.rel), slope = 1 - 1 / Math.max(1, P.ratio), T = P.thresh, W = 6;
    const makeup = P.makeup;
    let gr = this.gr;
    for (let s = 0; s < outL.length; s++) {
      const l = inL ? inL[s] : 0, rr = inR ? inR[s] : 0;
      const det = sc ? Math.abs(sc[s]) : Math.max(Math.abs(l), Math.abs(rr));
      const over = 20 * Math.log10(det / 5 + 1e-9) - T;
      const target = 2 * over <= -W ? 0 : 2 * over >= W ? slope * over : (slope * (over + W / 2) ** 2) / (2 * W);
      gr += (target - gr) * (target > gr ? a : r);
      const g = 10 ** ((makeup - gr) / 20);
      outL[s] = l * g;
      outR[s] = rr * g;
      if (grOut) grOut[s] = Math.min(10, gr / 2);
    }
    this.gr = gr < 1e-9 ? 0 : gr;
  }
}
