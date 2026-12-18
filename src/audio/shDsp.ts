// Processor of S&H, a dual sample and hold. Self-contained: its source is also loaded alone into an AudioWorklet.

/**
 * Two sample-and-hold channels. On each rising edge at Trig (1 V and up; low again at 0.1 V) a
 * channel takes the voltage at its input and holds it; in track mode it follows the input while
 * the trigger is high instead. In 1 is normalled to internal white noise (±5 V), In 2 to In 1 and
 * Trig 2 to Trig 1. Input channels: 0 In 1, 1 Trig 1, 2 In 2, 3 Trig 2. Output channels: Out 1, Out 2.
 */
export class ShDsp {
  /** Settings: the track switches, then which jacks are patched. */
  p = { th1: 0, th2: 0, in1On: 0, in2On: 0, trig2On: 0 };
  private readonly held = [0, 0];
  private readonly high = [false, false];
  private seed = 0x2545f491;

  constructor(_sampleRate: number) { /* no state depends on the rate */ }

  clear() { this.held[0] = this.held[1] = 0; }

  /** One channel at one sample: x is its input, g its trigger voltage, track its mode. */
  private step(c: number, x: number, g: number, track: boolean) {
    if (!this.high[c] && g >= 1) { this.high[c] = true; this.held[c] = x; }
    else if (this.high[c] && g <= 0.1) this.high[c] = false;
    else if (track && this.high[c]) this.held[c] = x;
    return this.held[c];
  }

  process(ins: ArrayLike<Float32Array>, out1: Float32Array, out2: Float32Array) {
    const P = this.p, in1 = ins[0], tr1 = ins[1], in2 = ins[2], tr2 = ins[3];
    const use1 = P.in1On >= 0.5 && !!in1, use2 = P.in2On >= 0.5 && !!in2, useT2 = P.trig2On >= 0.5 && !!tr2;
    const track1 = P.th1 >= 0.5, track2 = P.th2 >= 0.5;
    for (let s = 0; s < out1.length; s++) {
      // xorshift32 white noise, ±5 V
      let x = this.seed;
      x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
      this.seed = x >>> 0;
      const noise = (this.seed / 4294967296) * 10 - 5;
      const a = use1 ? in1[s] : noise;
      const b = use2 ? in2[s] : a;
      const t1 = tr1 ? tr1[s] : 0;
      const t2 = useT2 ? tr2[s] : t1;
      out1[s] = this.step(0, a, t1, track1);
      out2[s] = this.step(1, b, t2, track2);
    }
  }
}
