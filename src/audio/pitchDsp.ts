// Processor of PITCH, a pitch shifter. Self-contained: its source is also loaded alone into an AudioWorklet.

/**
 * Plays the last moments of the sound faster or slower than they came, which moves the pitch. The place it reads runs up to the newest sound that way, or
 * falls behind, so every now and then it jumps by up to Window seconds, with a short crossfade. It looks for the jump after which the wave
 * goes on most alike, which is one or more periods of a note: that is what keeps a held note from wobbling.
 * Input channels: 0 L, 1 R (normalled to L), 2 V/Oct. Output channels: L, R.
 */
export class PitchDsp {
  /** Longer than it ever reads back. */
  readonly ringsOut = 0.3;
  /** Settings: the knobs, then whether R is patched. */
  p = { semi: 0, fine: 0, window: 0.04, mix: 1, inROn: 0 };
  private readonly sr: number;
  private readonly size: number;
  private readonly buf: Float32Array[];
  /** Samples written. */
  private w = 0;
  /** How far back it reads, in samples, and the place it is leaving. */
  private d = 2;
  private old = 2;
  /** The crossfade between the two: samples left, and its length. */
  private left = 0;
  private fade = 1;

  constructor(sampleRate: number) {
    this.sr = sampleRate;
    this.size = 2 ** Math.ceil(Math.log2(sampleRate * 0.2));
    this.buf = [new Float32Array(this.size), new Float32Array(this.size)];
  }

  clear() { this.buf[0].fill(0); this.buf[1].fill(0); this.left = 0; }

  /** The sound of a side d samples back, along a curve through the four samples around that place. */
  private tap(b: Float32Array, d: number) {
    const m = this.size - 1, pos = this.w - 1 - d, i = Math.floor(pos), f = pos - i;
    const a = b[(i - 1) & m], x = b[i & m], y = b[(i + 1) & m], z = b[(i + 2) & m];
    const c1 = 0.5 * (y - a), c2 = a - 2.5 * x + 2 * y - 0.5 * z, c3 = 0.5 * (z - a) + 1.5 * (x - y);
    return ((c3 * f + c2) * f + c1) * f + x;
  }

  /** The place from `from` to `to` samples back where the sound is most like the one read now. */
  private alike(from: number, to: number) {
    const [l, r] = this.buf, m = this.size - 1, now = this.w - 1 - Math.round(this.d), POINTS = 96;
    const step = Math.max(1, Math.round((this.sr * 0.01) / POINTS));
    const like = (d: number) => {
      const at = this.w - 1 - d;
      let same = 0, power = 1e-9;
      for (let k = 0; k < POINTS * step; k += step) {
        const x = l[(at - k) & m] + r[(at - k) & m];
        same += x * (l[(now - k) & m] + r[(now - k) & m]);
        power += x * x;
      }
      return same / Math.sqrt(power);
    };
    const coarse = Math.max(1, Math.round((to - from) / 400));
    let best = Math.round(from), most = -Infinity;
    const look = (a: number, b: number, by: number) => { for (let d = a; d <= b; d += by) { const s = like(d); if (s > most) { most = s; best = d; } } };
    look(Math.round(from), to, coarse);
    if (coarse > 1) look(Math.max(2, best - coarse), best + coarse, 1);
    return best;
  }

  process(ins: ArrayLike<Float32Array>, outL: Float32Array, outR: Float32Array) {
    const P = this.p, inL = ins[0], inR = P.inROn >= 0.5 && ins[1] ? ins[1] : inL, cv = ins[2] ? ins[2][0] : 0;
    const ratio = 2 ** Math.max(-3, Math.min(3, (P.semi + P.fine / 100) / 12 + cv)), move = 1 - ratio;
    const jump = Math.max(0.01, Math.min(0.1, P.window)) * this.sr;
    // At a fast shift the place runs away quickly, so the crossfade must be shorter
    const fade = Math.max(16, Math.round(Math.min(jump * 0.3, (jump * 0.4) / Math.max(0.01, Math.abs(move)))));
    const near = 3 + fade * Math.max(0, -move), far = near + jump, m = this.size - 1, [l, r] = this.buf;
    for (let s = 0; s < outL.length; s++) {
      const dryL = inL ? inL[s] : 0, dryR = inR ? inR[s] : 0;
      l[this.w & m] = dryL; r[this.w & m] = dryR;
      this.w++;
      if (!this.left && ((move < 0 && this.d < near) || (move > 0 && this.d > far) || this.d < 2)) {
        this.old = this.d;
        const back = move > 0 ? -1 : 1, a = this.d + back * jump, b = this.d + (back * jump) / 2;
        this.d = this.alike(Math.max(2, Math.min(a, b)), Math.max(a, b)) + (this.d - Math.round(this.d));
        this.left = this.fade = fade;
      }
      let wetL = this.tap(l, this.d), wetR = this.tap(r, this.d);
      if (this.left) {
        const x = this.left / this.fade, g = x * x * (3 - 2 * x);
        wetL += (this.tap(l, this.old) - wetL) * g;
        wetR += (this.tap(r, this.old) - wetR) * g;
        this.old = Math.max(2, this.old + move);
        this.left--;
      }
      this.d = Math.max(2, this.d + move);
      outL[s] = dryL + (wetL - dryL) * P.mix;
      outR[s] = dryR + (wetR - dryR) * P.mix;
    }
  }
}
