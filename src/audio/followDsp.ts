// Processor of FOLLOW, an envelope follower. Self-contained: its source is also loaded alone into an AudioWorklet.

/**
 * Turns a signal's loudness into a control voltage. The input is rectified and smoothed, rising
 * with the Attack time and falling with the Release time, then scaled so that a 5 V peak at
 * Gain 1× gives 10 V. Input channel: 0 In. Output channels: Env (0–10 V), Inv (10 V minus Env),
 * then Gate (10 V while Env is above Threshold; it closes again below 70% of it).
 */
export class FollowDsp {
  /** Settings: the knobs. */
  p = { gain: 1, att: 0.005, rel: 0.2, thresh: 3 };
  private readonly sr: number;
  private env = 0;
  private open = false;

  constructor(sampleRate: number) { this.sr = sampleRate; }

  clear() { this.env = 0; this.open = false; }

  /** One-pole coefficient for time constant t (s). */
  private coef(t: number) { return 1 - Math.exp(-1 / Math.max(1, t * this.sr)); }

  process(ins: ArrayLike<Float32Array>, envOut: Float32Array, invOut: Float32Array, more: Float32Array[]) {
    const x = ins[0], gateOut = more[0], P = this.p;
    const a = this.coef(P.att), r = this.coef(P.rel), scale = 2 * P.gain, on = P.thresh, off = P.thresh * 0.7;
    let e = this.env, open = this.open;
    for (let s = 0; s < envOut.length; s++) {
      const v = x ? Math.abs(x[s]) : 0;
      e += (v - e) * (v > e ? a : r);
      const y = Math.min(10, e * scale);
      envOut[s] = y;
      invOut[s] = 10 - y;
      if (!open && y >= on) open = true;
      else if (open && y < off) open = false;
      if (gateOut) gateOut[s] = open ? 10 : 0;
    }
    this.env = e < 1e-12 ? 0 : e;
    this.open = open;
  }
}
