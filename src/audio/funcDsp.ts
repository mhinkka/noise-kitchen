// Processor of FUNC, a dual function generator. Self-contained: its source is also loaded alone into an AudioWorklet.

/**
 * Two rise-and-fall function generators, after Make Noise Maths. A trigger (rising edge at 1 V or
 * more, low again at 0.1 V) makes a channel rise to 10 V in the Rise time and fall back in the Fall
 * time: an envelope. Triggers during the rise are ignored; during the fall they start a new rise.
 * With Cycle on it retriggers itself at the end of each fall: an LFO. A voltage at In is followed,
 * but no faster than Rise going up and Fall going down: a slew limiter (and the fall of a triggered
 * cycle then ends at that voltage). Curve bends the shape from logarithmic through linear to
 * exponential. Time CV speeds both times up by one octave per volt.
 *
 * Input channels: 0 In 1, 1 Trig 1, 2 Time 1, 3 In 2, 4 Trig 2, 5 Time 2.
 * Output channels: Out 1, Out 2, then EOC 1 and EOC 2 (10 V from the end of a fall until the next rise).
 */
export class FuncDsp {
  /** Settings: the knobs and switches, then which In jacks are patched. */
  p = { rise1: 0.01, fall1: 0.5, curve1: 0, cycle1: 0, rise2: 0.5, fall2: 0.5, curve2: 0, cycle2: 0, in1On: 0, in2On: 0 };
  private readonly sr: number;
  /** Per channel: position on the linear scale (0–10), stage (0 idle, 1 rise, 2 fall), trigger state, EOC pulse samples left. */
  private readonly v = [0, 0];
  private readonly stage = [0, 0];
  private readonly high = [false, false];
  private readonly pulse = [0, 0];

  constructor(sampleRate: number) { this.sr = sampleRate; }

  clear() { this.v[0] = this.v[1] = 0; this.stage[0] = this.stage[1] = 0; }

  /** The curve's exponent for a Curve setting of −1…1: 1 is linear. */
  private power(c: number) { return 1 + 3 * Math.abs(c); }

  /** Bends x (0–1 on the linear scale) by the curve; outside 0–1 it continues straight. */
  private bend(x: number, c: number, k: number) {
    const a = Math.abs(x), s = x < 0 ? -1 : 1;
    if (a >= 1 || c === 0) return x;
    return s * (c > 0 ? a ** k : 1 - (1 - a) ** k);
  }

  /** The inverse of bend(): where on the linear scale a voltage lies. */
  private unbend(y: number, c: number, k: number) {
    const a = Math.abs(y), s = y < 0 ? -1 : 1;
    if (a >= 1 || c === 0) return y;
    return s * (c > 0 ? a ** (1 / k) : 1 - (1 - a) ** (1 / k));
  }

  private run(c: number, x: Float32Array | undefined, trig: Float32Array | undefined, time: Float32Array | undefined,
    out: Float32Array, eoc: Float32Array | undefined) {
    const P = this.p as Record<string, number>, n = c + 1;
    const curve = Math.max(-1, Math.min(1, P['curve' + n])), k = this.power(curve);
    const cycle = P['cycle' + n] >= 0.5, follow = P['in' + n + 'On'] >= 0.5 && !!x;
    // Time CV is read once per block: one octave faster per volt
    // A NaN arriving at any input would otherwise stay in v forever and silence the channel.
    const t0 = time ? time[0] : 0;
    const speed = 2 ** Math.max(-8, Math.min(8, Number.isFinite(t0) ? t0 : 0));
    const up = (10 * speed) / Math.max(1, P['rise' + n] * this.sr);
    const down = (10 * speed) / Math.max(1, P['fall' + n] * this.sr);
    const eocLen = Math.round(this.sr * 0.005);
    let v = Number.isFinite(this.v[c]) ? this.v[c] : 0, stage = this.stage[c], high = this.high[c], pulse = this.pulse[c];
    for (let s = 0; s < out.length; s++) {
      const g = trig ? trig[s] : 0;
      if (!high && g >= 1) { high = true; if (stage !== 1) stage = 1; }
      else if (high && g <= 0.1) high = false;
      if (stage === 0 && cycle) stage = 1;
      // Where the fall ends, and what an idle channel follows: In, or 0 V
      const floor = follow ? 10 * this.unbend(x![s] / 10, curve, k) : 0;
      if (stage === 1) {
        v += up;
        if (v >= 10) { v = 10; stage = 2; }
      } else if (stage === 2) {
        v -= down;
        if (v <= floor) { v = floor; stage = 0; pulse = eocLen; }
      } else if (follow) {
        v = floor > v ? Math.min(floor, v + up) : Math.max(floor, v - down);
      }
      out[s] = 10 * this.bend(v / 10, curve, k);
      if (eoc) eoc[s] = (stage === 0 && !cycle) || pulse > 0 ? 10 : 0;
      if (pulse > 0) pulse--;
    }
    this.v[c] = Math.abs(v) < 1e-9 ? 0 : v;
    this.stage[c] = stage; this.high[c] = high; this.pulse[c] = pulse;
  }

  process(ins: ArrayLike<Float32Array>, out1: Float32Array, out2: Float32Array, more: Float32Array[]) {
    this.run(0, ins[0], ins[1], ins[2], out1, more[0]);
    this.run(1, ins[3], ins[4], ins[5], out2, more[1]);
  }
}
