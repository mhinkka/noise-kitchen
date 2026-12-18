// Processor of DDL-2, a dual clock-syncable delay. Self-contained: its source is also loaded alone into an AudioWorklet.

/**
 * Two delay lines of up to ten seconds, used in one of four modes: 0 Dual (two delays, shared
 * controls), 1 Ping-pong (each delay feeds the other), 2 Single (one delay with a send/return
 * feedback loop) and 3 Cascade (Single with the second delay inside the feedback loop).
 * Input channels: 0 In L, 1 In R, 2 Time CV L, 3 Time CV R, 4 Feedback CV, 5 Mix CV, 6 Sync, 7 Loop, 8 Return.
 * Output channels: Out L, Out R, then Send.
 */
export class DdlDsp {
  /** Settings: the knobs, then which jacks are patched. */
  p = {
    time: 0.64, fb: 0.4, mix: 0.5, tl: 0, tr: 0, fba: 0, mixa: 0, mode: 0, fade: 0, loop: 0,
    inROn: 0, tlOn: 0, trOn: 0, retOn: 0, syncOn: 0, outROn: 0,
  };
  private readonly sr: number;
  private readonly n: number;
  private readonly buf: Float32Array[];
  private w = 0;
  /** Tape mode: the delay each head is at now, in samples. */
  private readonly tape = [0, 0];
  /** Fade mode: each line's two heads, and how far the fade from head A to head B has got (0 while idle). */
  private readonly headA = [0, 0];
  private readonly headB = [0, 0];
  private readonly fadePos = [0, 0];
  private readonly fadeStep: number;
  private readonly slew: number;
  /** Clock: samples since the last rising edge, the measured period, and the Schmitt trigger states. */
  private sinceClock = 0;
  private period = 0;
  private clockHigh = false;
  private loopHigh = false;
  /** Loop amount, smoothed so that switching it on or off does not click. */
  private loopAmt = 0;
  private readonly loopStep: number;
  /** False until the first sample, when the heads jump straight to their delay instead of gliding there. */
  private primed = false;

  constructor(sampleRate: number) {
    this.sr = sampleRate;
    this.n = Math.ceil(sampleRate * 10.2) + 8;
    this.buf = [new Float32Array(this.n), new Float32Array(this.n)];
    const d = 0.35 * sampleRate;
    this.tape[0] = this.tape[1] = this.headA[0] = this.headA[1] = d;
    this.fadeStep = 1 / (0.06 * sampleRate);
    this.slew = 1 - Math.exp(-1 / (0.12 * sampleRate));
    this.loopStep = 1 / (0.005 * sampleRate);
  }

  clear() {
    this.buf[0].fill(0);
    this.buf[1].fill(0);
  }

  /** The delay of a knob position (0–1, CV added), in samples: free running, or a ratio of the clock. */
  private delayOf(pos: number) {
    const x = pos < 0 ? 0 : pos > 1 ? 1 : pos;
    let s: number;
    if (this.p.syncOn >= 0.5 && this.period > 0) {
      const ratios = [1 / 8, 1 / 6, 1 / 4, 1 / 3, 1 / 2, 1, 2, 3, 4, 8];
      s = this.period * ratios[Math.round(x * (ratios.length - 1))];
    } else s = 0.001 * Math.pow(10000, x) * this.sr;
    return s < 2 ? 2 : s > this.n - 4 ? this.n - 4 : s;
  }

  /** Reads line c at a delay of d samples, interpolated. */
  private read(c: number, d: number) {
    const b = this.buf[c], n = this.n;
    let pos = this.w - d;
    if (pos < 0) pos += n;
    const i = Math.floor(pos), f = pos - i;
    const y0 = b[(i - 1 + n) % n], y1 = b[i % n], y2 = b[(i + 1) % n], y3 = b[(i + 2) % n];
    const c1 = 0.5 * (y2 - y0), c3 = 1.5 * (y1 - y2) + 0.5 * (y3 - y0), c2 = y0 - y1 + c1 - c3;
    return ((c3 * f + c2) * f + c1) * f + y1;
  }

  /** Line c's output for a target delay: the head glides there (tape) or the output crossfades to a new head (fade). */
  private tap(c: number, target: number) {
    if (this.p.fade < 0.5) {
      this.tape[c] += (target - this.tape[c]) * this.slew;
      this.headA[c] = this.tape[c]; // so that switching to fade starts from here
      return this.read(c, this.tape[c]);
    }
    this.tape[c] = this.headA[c];
    if (this.fadePos[c] === 0) {
      if (Math.abs(target - this.headA[c]) < 1) return this.read(c, this.headA[c]);
      this.headB[c] = target;
    }
    const g = (this.fadePos[c] += this.fadeStep);
    if (g >= 1) {
      this.headA[c] = this.headB[c];
      this.fadePos[c] = 0;
      return this.read(c, this.headA[c]);
    }
    return this.read(c, this.headA[c]) * (1 - g) + this.read(c, this.headB[c]) * g;
  }

  /** Soft limit at about ±10 V, so that high feedback saturates instead of growing without end. */
  private limit(v: number) {
    const a = v < 0 ? -v : v;
    if (a <= 6) return v;
    const y = 6 + 4 * Math.tanh((a - 6) / 4);
    return v < 0 ? -y : y;
  }

  process(ins: ArrayLike<Float32Array>, outL: Float32Array, outR: Float32Array, more: Float32Array[]) {
    const P = this.p, len = outL.length, send = more[0];
    const ch = (i: number) => ins[i];
    const inL = ch(0), inR = ch(1), cvL = ch(2), cvR = ch(3), cvFb = ch(4), cvMix = ch(5), sync = ch(6), loopIn = ch(7), ret = ch(8);
    const mode = Math.round(P.mode), inROn = P.inROn >= 0.5, retOn = P.retOn >= 0.5, outROn = P.outROn >= 0.5;
    const b0 = this.buf[0], b1 = this.buf[1];
    for (let s = 0; s < len; s++) {
      // Clock: a rising edge above 1 V; its period sets the synced delay times
      const clk = sync ? sync[s] : 0;
      this.sinceClock++;
      if (!this.clockHigh && clk > 1) {
        this.clockHigh = true;
        if (this.sinceClock > this.sr * 0.002 && this.sinceClock < this.sr * 20) this.period = this.sinceClock;
        this.sinceClock = 0;
      } else if (this.clockHigh && clk < 0.5) this.clockHigh = false;
      if (this.sinceClock > this.sr * 20) this.period = 0;
      // Loop: the button, or a gate above 1 V
      const lv = loopIn ? loopIn[s] : 0;
      if (!this.loopHigh && lv > 1) this.loopHigh = true;
      else if (this.loopHigh && lv < 0.5) this.loopHigh = false;
      const loopOn = P.loop >= 0.5 || this.loopHigh;
      this.loopAmt += loopOn ? Math.min(this.loopStep, 1 - this.loopAmt) : -Math.min(this.loopStep, this.loopAmt);
      // Time CV L is normalled to +5 V, so its knob offsets the time; Time CV R is normalled to Time CV L
      const vL = P.tlOn >= 0.5 && cvL ? cvL[s] : 5;
      const vR = P.trOn >= 0.5 && cvR ? cvR[s] : vL;
      const dL = this.delayOf(P.time + vL * P.tl / 10), dR = this.delayOf(P.time + vR * P.tr / 10);
      if (!this.primed) {
        this.primed = true;
        this.tape[0] = this.headA[0] = dL;
        this.tape[1] = this.headA[1] = dR;
      }
      let fb = P.fb + (cvFb ? cvFb[s] : 0) * P.fba / 10;
      fb = fb < 0 ? 0 : fb > 1.1 ? 1.1 : fb;
      let mix = P.mix + (cvMix ? cvMix[s] : 0) * P.mixa / 10;
      mix = mix < 0 ? 0 : mix > 1 ? 1 : mix;
      const la = this.loopAmt, inGain = 1 - la, fbUse = fb + (1 - fb) * la;
      const l = inL ? inL[s] : 0;
      let oL: number, oR: number, snd = 0;
      if (mode <= 1) {
        // Dual: In R is normalled to In L. Ping-pong: an empty In R feeds nothing, so echoes bounce from the left
        const r = inROn && inR ? inR[s] : mode === 0 ? l : 0;
        const wL = this.tap(0, dL), wR = this.tap(1, dR);
        const fL = mode === 0 ? wL : wR, fR = mode === 0 ? wR : wL;
        b0[this.w] = la > 0.999 ? fL : this.limit(l * inGain + fbUse * fL);
        b1[this.w] = la > 0.999 ? fR : this.limit(r * inGain + fbUse * fR);
        if (outROn) {
          oL = l * (1 - mix) + wL * mix;
          oR = r * (1 - mix) + wR * mix;
        } else {
          // Out R empty: both sides are mixed into Out L
          const dry = mode === 0 ? 0.5 * (l + r) : inROn ? 0.5 * (l + r) : l;
          oL = oR = dry * (1 - mix) + (mode === 0 ? 0.5 : 1) * (wL + wR) * mix;
        }
      } else {
        // Single and Cascade: one mono delay whose feedback runs through Send and Return
        const x = inROn && inR ? 0.5 * (l + inR[s]) : l;
        const w = this.tap(0, dL);
        snd = w;
        const back = retOn && ret ? ret[s] : w;
        let loop = back, second = w;
        if (mode === 3) {
          // Cascade: the second delay sits in the main delay's feedback loop
          b1[this.w] = back;
          loop = second = this.tap(1, dR);
        }
        b0[this.w] = la > 0.999 ? loop : this.limit(x * inGain + fbUse * loop);
        oL = x * (1 - mix) + w * mix;
        oR = x * (1 - mix) + (mode === 3 ? second : w) * mix;
      }
      outL[s] = oL;
      outR[s] = oR;
      if (send) send[s] = snd;
      if (++this.w >= this.n) this.w = 0;
    }
  }
}
