// Processor of SLEW, a dual slew limiter. Self-contained: its source is also loaded alone into an AudioWorklet.

/**
 * Two slew limiters: each output follows its input, but no faster than the Rise time going up and
 * the Fall time going down. Linear shape: the time is how long a 10 V jump takes, so smaller jumps
 * are quicker. Exponential shape: every jump settles to within 1% in that time, like a lag
 * filter. In 2 is normalled to In 1. Input channels: 0 In 1, 1 In 2. Output channels: Out 1, Out 2.
 */
export class SlewDsp {
  /** Settings: the knobs and switches, then whether In 2 is patched. */
  p = { rise1: 0.1, fall1: 0.1, shape1: 0, rise2: 0.1, fall2: 0.1, shape2: 0, in2On: 0 };
  private readonly sr: number;
  private readonly y = [0, 0];

  constructor(sampleRate: number) { this.sr = sampleRate; }

  clear() { this.y[0] = this.y[1] = 0; }

  /** Per-sample step for time t (s): a voltage for the linear shape, a coefficient for the exponential one. */
  private rate(t: number, exp: boolean) {
    const n = Math.max(1, t * this.sr);
    return exp ? 1 - Math.exp(-4.6 / n) : 10 / n;
  }

  private run(c: number, x: ArrayLike<number> | null, out: Float32Array) {
    const P = this.p as Record<string, number>, k = c + 1, exp = P['shape' + k] >= 0.5;
    const up = this.rate(P['rise' + k], exp), down = this.rate(P['fall' + k], exp);
    let y = this.y[c];
    for (let s = 0; s < out.length; s++) {
      const d = (x ? x[s] : 0) - y;
      if (exp) y += d * (d > 0 ? up : down);
      else y += d > 0 ? Math.min(d, up) : Math.max(d, -down);
      out[s] = y;
    }
    this.y[c] = Math.abs(y) < 1e-12 ? 0 : y; // no denormals
  }

  process(ins: ArrayLike<Float32Array>, out1: Float32Array, out2: Float32Array) {
    const in1 = ins[0] ?? null, in2 = this.p.in2On >= 0.5 && ins[1] ? ins[1] : in1;
    this.run(0, in1, out1);
    this.run(1, in2, out2);
  }
}
