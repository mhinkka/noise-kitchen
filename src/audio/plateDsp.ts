// The plate reverb's signal processing, after Jon Dattorro's "Effect Design, Part 1" (1997) figure-eight
// tank. This class must stay self-contained (no imports, no outside names): its source text is also
// loaded on its own into an AudioWorklet.

/** Settings of the reverb, in the units of the PLATE module's knobs. */
export interface PlateSettings {
  /** Pre-delay, seconds. */ predelay: number;
  /** Size, 0–1: scales every delay of the tank. */ size: number;
  /** Input diffusion amount, 0–1. */ diffusion: number;
  /** Decay, 0–1: how much of the sound survives each trip round the tank. */ decay: number;
  /** Input low cut and high cut, Hz. */ inlow: number; inhigh: number;
  /** Low cut and high cut (damping) inside the tank, Hz. */ vlow: number; vhigh: number;
  /** Modulation speed (Hz), depth (0–1) and shape (0 falling ramp, 0.5 triangle, 1 rising ramp). */
  mspeed: number; mdepth: number; mshape: number;
  /** 1 holds the sound in the tank indefinitely and lets nothing new in. */ freeze: number;
  /** 1 runs the input through the diffusers, 0 sends it straight into the tank. */ diffin: number;
}

/** A delay line with fractional, linearly interpolated reads. */
interface Line { b: Float32Array; w: number }

/**
 * Stereo plate reverb. process() takes five input channels: left and right audio (±5 V) and three
 * control voltages (Size, Decay, Freeze), and writes the wet stereo signal only.
 */
export class PlateDsp {
  /** Longer than any of its delays, so a silent output means an empty tank. */
  readonly ringsOut = 1;
  /** Current settings; assign fields to change them. */
  p: PlateSettings = {
    predelay: 0, size: 0.5, diffusion: 1, decay: 0.7, inlow: 10, inhigh: 20000, vlow: 10, vhigh: 8000,
    mspeed: 0.5, mdepth: 0.5, mshape: 0.5, freeze: 0, diffin: 1,
  };
  private readonly sr: number;
  private readonly k: number; // the paper's delay lengths are for 29761 Hz
  private readonly pre: Line;
  private readonly diff: Line[];
  private readonly apL1: Line; private readonly dL1: Line; private readonly apL2: Line; private readonly dL2: Line;
  private readonly apR1: Line; private readonly dR1: Line; private readonly apR2: Line; private readonly dR2: Line;
  private scale = -1; // the current tank size factor, glided towards its target
  private inGain = 1;
  private phase = 0;
  private inLp = 0; private inHp = 0;
  private dampL = 0; private dampR = 0; private lowL = 0; private lowR = 0;
  private tankL = 0; private tankR = 0;

  /** Allocates every delay line for the largest Size at sample rate sr. */
  constructor(sr: number) {
    this.sr = sr;
    this.k = sr / 29761;
    const MAX_SCALE = 2, EXCURSION = 40;
    const line = (n: number, tank = true): Line =>
      ({ b: new Float32Array(Math.ceil(n * this.k * (tank ? MAX_SCALE : 1) + EXCURSION * this.k) + 4), w: 0 });
    this.pre = { b: new Float32Array(Math.ceil(sr * 0.5) + 4), w: 0 };
    this.diff = [142, 107, 379, 277].map(n => line(n, false));
    this.apL1 = line(672); this.dL1 = line(4453); this.apL2 = line(1800); this.dL2 = line(3720);
    this.apR1 = line(908); this.dR1 = line(4217); this.apR2 = line(2656); this.dR2 = line(3163);
  }

  /** Empties the reverb at once. */
  clear() {
    for (const l of [this.pre, ...this.diff, this.apL1, this.dL1, this.apL2, this.dL2, this.apR1, this.dR1, this.apR2, this.dR2]) l.b.fill(0);
    this.inLp = this.inHp = this.dampL = this.dampR = this.lowL = this.lowR = this.tankL = this.tankR = 0;
  }

  /** Processes one block: ins holds up to five channels (missing ones read as silence). */
  process(ins: ArrayLike<Float32Array>, outL: Float32Array, outR: Float32Array) {
    const n = outL.length, p = this.p, sr = this.sr, k = this.k;
    const ch = (i: number) => (ins.length > i && ins[i].length ? ins[i] : null);
    const avg = (a: Float32Array | null) => { if (!a) return 0; let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s / a.length; };
    const L = ch(0), R = ch(1);
    // Control voltages: 10 V spans the whole knob range; Freeze opens at 1 V
    const size = Math.min(1, Math.max(0, p.size + avg(ch(2)) / 10));
    const decay = Math.min(1, Math.max(0, p.decay + avg(ch(3)) / 10));
    const fz = ch(4), frozen = p.freeze >= 0.5 || (!!fz && fz[fz.length - 1] >= 1);
    const target = 0.05 + 1.95 * size * size;
    if (this.scale < 0) this.scale = target;
    const g = frozen ? 1 : 0.9999 - 0.6 * (1 - decay) * (1 - decay);
    const dd2 = Math.min(0.5, Math.max(0.25, g + 0.15));
    const coef = (hz: number) => 1 - Math.exp((-2 * Math.PI * Math.min(hz, sr * 0.45)) / sr);
    const aInHigh = coef(p.inhigh), aInLow = coef(p.inlow), aDamp = coef(p.vhigh), aLow = coef(p.vlow);
    const c1 = 0.75 * p.diffusion, c2 = 0.625 * p.diffusion;
    const exc = p.mdepth * 16 * k, shape = Math.min(0.98, Math.max(0.02, p.mshape)), dPhase = p.mspeed / sr;
    const preLen = Math.max(1, p.predelay * sr);
    const inTarget = frozen ? 0 : 1;
    const wave = (t: number) => { t -= Math.floor(t); return (t < shape ? t / shape : (1 - t) / (1 - shape)) * 2 - 1; };

    const read = (l: Line, d: number) => {
      const len = l.b.length;
      let pos = l.w - d;
      while (pos < 0) pos += len;
      const i = Math.floor(pos), f = pos - i;
      return l.b[i % len] * (1 - f) + l.b[(i + 1) % len] * f;
    };
    const write = (l: Line, v: number) => { l.b[l.w] = v; l.w = (l.w + 1) % l.b.length; };
    const allpass = (l: Line, x: number, d: number, gain: number) => {
      const z = read(l, d), v = x + gain * z;
      write(l, v);
      return z - gain * v;
    };
    const delay = (l: Line, x: number, d: number) => { write(l, x); return read(l, d); };

    for (let i = 0; i < n; i++) {
      this.scale += (target - this.scale) * 0.0005;
      this.inGain += (inTarget - this.inGain) * 0.002;
      const s = this.scale * k;
      // Input: mono sum, pre-delay, low and high cut, diffusion
      let x = ((L ? L[i] : 0) + (R ? R[i] : 0)) * 0.1; // ±5 V on both sides → ±1
      x = delay(this.pre, x, preLen);
      this.inLp += aInHigh * (x - this.inLp);
      this.inHp += aInLow * (this.inLp - this.inHp);
      x = this.inLp - this.inHp;
      if (p.diffin >= 0.5) {
        x = allpass(this.diff[0], x, 142 * k, c1);
        x = allpass(this.diff[1], x, 107 * k, c1);
        x = allpass(this.diff[2], x, 379 * k, c2);
        x = allpass(this.diff[3], x, 277 * k, c2);
      }
      x = x * this.inGain + 1e-18;
      // Tank: two halves, each feeding the other
      this.phase += dPhase;
      if (this.phase >= 1) this.phase -= 1;
      const mL = wave(this.phase) * exc, mR = wave(this.phase + 0.25) * exc;
      let l = allpass(this.apL1, x + g * this.tankR, 672 * s + mL, -0.7);
      l = delay(this.dL1, l, 4453 * s);
      let r = allpass(this.apR1, x + g * this.tankL, 908 * s + mR, -0.7);
      r = delay(this.dR1, r, 4217 * s);
      if (!frozen) {
        this.dampL += aDamp * (l - this.dampL); this.lowL += aLow * (this.dampL - this.lowL); l = this.dampL - this.lowL;
        this.dampR += aDamp * (r - this.dampR); this.lowR += aLow * (this.dampR - this.lowR); r = this.dampR - this.lowR;
      }
      l = allpass(this.apL2, l * g, 1800 * s, dd2);
      r = allpass(this.apR2, r * g, 2656 * s, dd2);
      this.tankL = delay(this.dL2, l, 3720 * s);
      this.tankR = delay(this.dR2, r, 3163 * s);
      // Output taps
      outL[i] = 3 * (read(this.dR1, 266 * s) + read(this.dR1, 2974 * s) - read(this.apR2, 1913 * s) + read(this.dR2, 1996 * s)
        - read(this.dL1, 1990 * s) - read(this.apL2, 187 * s) - read(this.dL2, 1066 * s));
      outR[i] = 3 * (read(this.dL1, 353 * s) + read(this.dL1, 3627 * s) - read(this.apL2, 1228 * s) + read(this.dL2, 2673 * s)
        - read(this.dR1, 2111 * s) - read(this.apR2, 335 * s) - read(this.dR2, 121 * s));
    }
  }
}
