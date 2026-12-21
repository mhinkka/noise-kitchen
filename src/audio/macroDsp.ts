// The MACRO oscillator's signal processing: sixteen synthesis models in two banks (pitched, then
// noise and percussion), each played with Harmonics, Timbre and Morph, plus a low-pass gate.
// This class must stay self-contained (no imports, no outside names): its source text is also
// loaded on its own into an AudioWorklet.

/** Settings of the oscillator, in the units of the MACRO module's knobs. */
export interface MacroSettings {
  /** Synthesis model, 0–15. */ model: number;
  /** Pitch offset from C4, semitones. */ freq: number;
  /** The three macro controls, 0–1. */ harm: number; timbre: number; morph: number;
  /** Attenuverters (−1 to 1) for the Timbre, FM and Morph inputs. */ tcv: number; fmcv: number; mcv: number;
  /** Low-pass gate decay and colour, 0–1. */ decay: number; color: number;
  /** 1 while a cable is plugged into Trig or Level. */ trigOn: number; levelOn: number;
}

/**
 * Macro oscillator. process() takes eight input channels: V/Oct, FM, Harmonics, Timbre, Morph and
 * Model control voltages, then Trig and Level, and writes the main and auxiliary outputs (±5 V).
 */
export class MacroDsp {
  /** Current settings; assign fields to change them. */
  p: MacroSettings = { model: 0, freq: 0, harm: 0.5, timbre: 0.5, morph: 0.5, tcv: 0, fmcv: 0, mcv: 0, decay: 0.5, color: 0.5, trigOn: 0, levelOn: 0 };
  private readonly sr: number;
  private readonly ph = new Float64Array(16); // oscillator phases, 0–1
  private readonly ic1 = new Float64Array(8); // filter states
  private readonly ic2 = new Float64Array(8);
  private readonly ry1 = new Float64Array(6); // modal resonator states
  private readonly ry2 = new Float64Array(6);
  private readonly rnd = new Float64Array(8); // fixed random offsets per voice
  private readonly tables: Float32Array[];
  private readonly ks: Float32Array; // string delay line
  private ksW = 0; private ksLp = 0; private ksAp = 0; private ksEx = 0; private exLp = 0;
  private seed = 22222;
  private trigHigh = false;
  private lastSemis = NaN; // pitch and model of the last block, to strike on changes while Trig is unpatched
  private lastModel = -1;
  private age = 1e9; // samples since the last trigger
  private lpg = 0; private lpgLp = 0; private fmFb = 0; private bp1 = 0; private pg = 1; private pk = 1;
  private hushed = 0; // samples for which a struck sound has been too quiet to hear, while only Trig can bring it back
  // Results of the last svf() call
  private lp = 0; private bp = 0; private hp = 0;

  /** Builds the wavetables and the string's delay line for sample rate sr. */
  constructor(sr: number) {
    this.sr = sr;
    for (let i = 0; i < 8; i++) this.rnd[i] = this.noise();
    // Wavetables: sine, triangle, saw, square, narrow pulse, organ, formant, metallic
    const N = 512, spec: ((k: number) => number)[] = [
      k => (k === 1 ? 1 : 0),
      k => (k % 2 ? ((k - 1) / 2) % 2 ? -1 / (k * k) : 1 / (k * k) : 0),
      k => 1 / k,
      k => (k % 2 ? 1 / k : 0),
      k => Math.sin(Math.PI * k * 0.2) / k,
      k => ({ 1: 1, 2: 0.6, 4: 0.45, 8: 0.3 } as Record<number, number>)[k] ?? 0,
      k => Math.exp(-((k - 6) ** 2) / 4) + (k === 1 ? 0.4 : 0),
      k => (k % 4 === 1 ? 0.8 / Math.sqrt(k) : 0),
    ];
    this.tables = spec.map(a => {
      const t = new Float32Array(N + 1);
      let peak = 0;
      for (let i = 0; i < N; i++) {
        let v = 0;
        for (let k = 1; k <= 24; k++) { const w = a(k); if (w) v += w * Math.sin((2 * Math.PI * k * i) / N); }
        t[i] = v; peak = Math.max(peak, Math.abs(v));
      }
      for (let i = 0; i < N; i++) t[i] /= peak || 1;
      t[N] = t[0];
      return t;
    });
    this.ks = new Float32Array(Math.ceil(sr / 10) + 4);
  }

  /** Silences every model at once. */
  clear() {
    this.ic1.fill(0); this.ic2.fill(0); this.ry1.fill(0); this.ry2.fill(0); this.ks.fill(0);
    this.lpg = this.lpgLp = this.ksLp = this.ksAp = this.ksEx = this.fmFb = 0;
    this.age = 1e9;
  }

  /** Processes one block. */
  process(ins: ArrayLike<Float32Array>, outL: Float32Array, outR: Float32Array) {
    const n = outL.length, p = this.p, sr = this.sr;
    const ch = (i: number) => (ins.length > i && ins[i].length ? ins[i] : null);
    const avg = (i: number) => { const a = ch(i); if (!a) return 0; let s = 0; for (let j = 0; j < a.length; j++) s += a[j]; return s / a.length; };
    const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
    // Block-rate controls: 1 V/oct pitch, FM through its attenuverter, 10 V spans every other knob
    const semis = p.freq + 12 * (avg(0) + avg(1) * p.fmcv);
    const f = clamp(261.6256 * 2 ** (semis / 12), 4, sr * 0.45), dt = f / sr;
    const h = clamp(p.harm + avg(2) / 10), t = clamp(p.timbre + (avg(3) / 10) * p.tcv), m = clamp(p.morph + (avg(4) / 10) * p.mcv);
    const model = Math.round(clamp(p.model + (avg(5) / 10) * 16, 0, 15));
    const trig = ch(6), lvl = p.levelOn ? clamp(avg(7) / 8) : 1;
    // Without a Trig cable, a new note (a pitch jump of half a semitone or more) or a new model strikes,
    // so the percussive models also play from V/Oct alone; String and Modal are also bowed continuously.
    const autoStrike = !p.trigOn && (model !== this.lastModel || Math.abs(semis - this.lastSemis) >= 0.5);
    const bow = p.trigOn ? 0 : 1;
    this.lastSemis = semis; this.lastModel = model;
    const percussive = model >= 11;
    // A struck sound that has died away: nothing to compute until Trig rises
    if (!p.trigOn || p.levelOn) this.hushed = 0;
    if (this.hushed > sr / 2) {
      let high = this.trigHigh, struck = false;
      if (trig) for (let i = 0; i < n && !struck; i++) { if (high) high = trig[i] > 0.1; else struck = trig[i] >= 1; }
      if (!struck) { this.trigHigh = high; outL.fill(0); outR.fill(0); return; }
      this.hushed = 0;
    }
    const lpgDecay = Math.exp(-1 / ((0.02 * 2 ** (p.decay * 7)) * sr));
    const TAU = 2 * Math.PI;
    const BOW_STRING = 0.12, BOW_MODAL = 0.03; // continuous excitation levels while Trig is unpatched
    const blep = (x: number, d: number) => (x < d ? ((x /= d), x + x - x * x - 1) : x > 1 - d ? ((x = (x - 1) / d), x * x + x + x + 1) : 0);
    const saw = (x: number, d: number) => 2 * x - 1 - blep(x, d);
    const sqr = (x: number, d: number, w: number) => (x < w ? 1 : -1) + blep(x, d) - blep((x - w + 1) % 1, d);
    const adv = (i: number, d: number) => { let v = this.ph[i] + d; v -= Math.floor(v); this.ph[i] = v; return v; };
    const svfK = (fc: number, q: number) => { this.pg = Math.tan((Math.PI * clamp(fc, 10, sr * 0.45)) / sr); this.pk = 1 / q; };
    const table = (i: number, x: number) => { const tb = this.tables[i], pos = x * 512, j = Math.floor(pos), fr = pos - j; return tb[j] + (tb[j + 1] - tb[j]) * fr; };

    // Per-model block setup
    const CHORDS = [[0, 12, 24, 36], [0, 7, 12, 19], [0, 5, 7, 12], [0, 3, 7, 12], [0, 3, 7, 10], [0, 3, 10, 14], [0, 3, 10, 17], [0, 2, 9, 16], [0, 4, 11, 14], [0, 4, 7, 11], [0, 4, 7, 12]];
    const VOWELS = [[800, 1150, 2900], [350, 2000, 2800], [270, 2140, 2950], [450, 800, 2830], [325, 700, 2700]];
    const RATIOS = [1, 1.5, 2, 3, 4, 5, 6, 7, 8, 0.5];
    const BELL = [1, 2.756, 5.404, 8.933, 13.34, 18.64];
    let chord: number[] = [], formants: number[] = [], modal: { c: number; r2: number; amp: number }[] = [];
    if (model === 6) {
      const c = CHORDS[Math.round(h * 10)], inv = Math.floor(t * 3.999);
      chord = c.map((s, i) => 2 ** ((s + (i < inv ? 12 : 0) - 12) / 12));
    } else if (model === 7) {
      const pos = t * 3.999, i = Math.floor(pos), fr = pos - i, shift = 2 ** (h - 0.5);
      formants = [0, 1, 2].map(k => (VOWELS[i][k] + (VOWELS[i + 1][k] - VOWELS[i][k]) * fr) * shift);
    } else if (model === 12) {
      const T = 0.25 * 2 ** (m * 5);
      modal = BELL.map((b, k) => {
        const ratio = (k + 1) * (b / (k + 1)) ** h, w = (TAU * f * ratio) / sr;
        const r = Math.exp(-6.91 / (T / (1 + k * 0.6) * sr));
        return { c: w < Math.PI * 0.95 ? 2 * r * Math.cos(w) : 0, r2: r * r, amp: (0.15 + 0.85 * t) ** k * (1 - r) * 14 };
      });
    }

    for (let i = 0; i < n; i++) {
      // Trigger input: rises at 1 V, falls at 0.1 V
      let fired = autoStrike && i === 0;
      if (trig) {
        const v = trig[i];
        if (!this.trigHigh && v >= 1) { this.trigHigh = true; fired = true; } else if (this.trigHigh && v <= 0.1) this.trigHigh = false;
      }
      if (fired) { this.age = 0; this.lpg = 1; if (model === 11) this.ksEx = Math.round(sr / f); }
      const age = this.age++ / sr;
      let out = 0, aux = 0;
      switch (model) {
        case 0: { // Virtual analog: a pulse and a detuned saw
          const a = adv(0, dt), b = adv(1, dt * 2 ** ((h - 0.5) * 2)); // ±1 octave detune
          const pulse = sqr(a, dt, 0.5 - t * 0.45), s2 = saw(b, dt * 2 ** ((h - 0.5) * 2));
          out = 0.6 * ((1 - m) * pulse + m * s2) + 0.3 * (m * pulse + (1 - m) * s2);
          aux = 0.5 * (pulse + s2);
          break;
        }
        case 1: { // Waveshaper: a folded, then clipped triangle
          const a = adv(0, dt), tri = 1 - 4 * Math.abs(a - 0.5), x = tri + (m - 0.5) * 0.8;
          const g = 1 + t * 7, fold = Math.sin(x * g * Math.PI * 0.5), clip = Math.tanh(x * g) / Math.tanh(g);
          out = (1 - h) * fold + h * clip;
          aux = Math.sin(x * x * g * 2) * 0.8;
          break;
        }
        case 2: { // Two-operator FM with feedback
          const ratio = RATIOS[Math.round(h * 9)], a = adv(0, dt), b = adv(1, dt * ratio);
          const mod = Math.sin(TAU * b + m * 2.5 * this.fmFb);
          this.fmFb = mod;
          out = Math.sin(TAU * a + t * t * 10 * mod);
          aux = Math.sin(TAU * adv(2, dt * 0.5) + t * t * 6 * mod);
          break;
        }
        case 3: { // Grain formant: a formant burst on every cycle
          const a = adv(0, dt);
          if (a < dt) { this.ph[1] = 0; this.ph[2] = 0; this.bp1 = 0; }
          this.bp1 += 1;
          const win = Math.exp(-this.bp1 * dt * (1.5 + (1 - m) * 14));
          const f1 = 2 ** (t * 5 + 0.5), f2 = f1 * (1 + h * 3);
          const s1 = Math.sin(TAU * adv(1, dt * f1)), s2 = Math.sin(TAU * adv(2, dt * f2));
          out = (s1 + 0.6 * s2) * win;
          aux = s1 * win;
          break;
        }
        case 4: { // Harmonic: additive, a bump of harmonics centred by Timbre
          const a = adv(0, dt), c = 1 + t * 15, w = 0.4 + m * 6;
          let sum = 0, odd = 0, norm = 0;
          for (let k = 1; k <= 16 && k * f < sr * 0.45; k++) {
            let amp = Math.exp(-((k - c) ** 2) / (2 * w * w));
            if (k % 2 === 0) amp *= 1 - h * 0.9;
            const s = Math.sin(TAU * k * a) * amp;
            sum += s; norm += amp; if (k % 2) odd += s;
          }
          out = sum / Math.max(1, norm * 0.7);
          aux = odd / Math.max(1, norm * 0.7);
          break;
        }
        case 5: { // Wavetable: Timbre scans the tables, Harmonics bends the phase, Morph crushes bits
          const a = adv(0, dt), warp = a ** (2 ** ((h - 0.5) * 3));
          const pos = t * 6.999, j = Math.floor(pos), fr = pos - j;
          const clean = table(j, warp) * (1 - fr) + table(j + 1, warp) * fr;
          const steps = 2 ** (1 + (1 - m) * 11);
          out = m > 0.02 ? Math.round(clean * steps) / steps : clean;
          aux = table(j, a) * (1 - fr) + table(j + 1, a) * fr;
          break;
        }
        case 6: { // Chords: four voices, Harmonics picks the chord, Timbre the inversion, Morph the wave
          let sum = 0, root = 0;
          chord.forEach((r, k) => {
            const d = dt * r, x = adv(k, d);
            const w = m < 0.5 ? saw(x, d) * (1 - m * 2) + sqr(x, d, 0.5) * m * 2
              : sqr(x, d, 0.5) * (2 - m * 2) + (Math.sin(TAU * x) + 0.5 * Math.sin(2 * TAU * x)) * (m * 2 - 1);
            sum += w; if (k === 0) root = Math.sin(TAU * adv(8, d * 0.5));
          });
          out = sum * 0.2;
          aux = root * 0.8;
          break;
        }
        case 7: { // Vowels: a buzz through three formant filters
          const a = adv(0, dt), buzz = saw(a, dt), ex = buzz * (1 - m) + this.noise() * m;
          let sum = 0;
          formants.forEach((fc, k) => { svfK(fc, 9); this.svf(k, ex); sum += this.bp * [1, 0.55, 0.3][k]; });
          out = Math.tanh(sum * 1.6);
          aux = buzz * 0.7;
          break;
        }
        case 8: { // Swarm: eight drifting saws
          let sum = 0, sine = 0;
          for (let k = 0; k < 8; k++) {
            const d = dt * 2 ** ((this.rnd[k] * h * 7) / 12), x = adv(k, d);
            const env = 0.5 + 0.5 * Math.sin(TAU * adv(8 + k, ((0.1 + t * t * 15) * (0.7 + 0.3 * this.rnd[k])) / sr));
            const s = Math.sin(TAU * x);
            sum += env * (saw(x, d) * (1 - m) + s * m); sine += env * s;
          }
          out = sum * 0.22;
          aux = sine * 0.22;
          break;
        }
        case 9: { // Filtered noise: Morph sweeps low-pass to band-pass to high-pass
          const x = this.noise();
          svfK(f * 2 ** ((t - 0.5) * 6), 0.5 + h * h * 30);
          this.svf(0, x);
          out = m < 0.5 ? this.lp * (1 - m * 2) + this.bp * m * 2 : this.bp * (2 - m * 2) + this.hp * (m * 2 - 1);
          svfK(f * 2 ** ((t - 0.5) * 6) * 1.5, 0.5 + h * h * 30);
          this.svf(1, x);
          aux = this.bp;
          out = Math.tanh(out * 0.9);
          break;
        }
        case 10: { // Particles: random impulses ringing a resonant filter
          const rate = 2 ** (t * 11) / sr;
          let dust = 0;
          if (Math.random() < rate) {
            dust = this.noise();
            svfK(f * 2 ** (this.noise() * h * 2), 2 + m * m * 80);
            this.ic1[3] = this.pg; this.ic2[3] = this.pk;
          }
          this.pg = this.ic1[3] || 0.05; this.pk = this.ic2[3] || 0.5;
          this.svf(0, dust * 8);
          out = Math.tanh(this.bp * 1.5);
          aux = dust;
          break;
        }
        case 11: { // String: a plucked, slightly stiff string (Karplus-Strong)
          // The two filters in the loop delay the string too: without taking that off its length, it plays flat, the higher the more
          const damp = 0.25 + 0.75 * t, c = -h * 0.6, late = (1 - damp) / damp + (1 - c) / (1 + c);
          const L = Math.max(1, Math.min(this.ks.length - 2, sr / f - late)), len = this.ks.length;
          let pos = this.ksW - L; while (pos < 0) pos += len;
          const j = Math.floor(pos), fr = pos - j, y = this.ks[j % len] * (1 - fr) + this.ks[(j + 1) % len] * fr;
          this.ksLp += damp * (y - this.ksLp);
          const ap = c * this.ksLp + this.ksAp; this.ksAp = this.ksLp - c * ap;
          let ex = 0;
          if (this.ksEx > 0 || bow) { if (this.ksEx > 0) this.ksEx--; this.exLp += (0.1 + 0.9 * t) * (this.noise() - this.exLp); ex = this.exLp * (this.ksEx > 0 ? 1 : BOW_STRING); }
          const g = 10 ** (-3 / ((0.15 * 2 ** (m * 5.5)) * f));
          this.ks[this.ksW] = ex + g * ap;
          this.ksW = (this.ksW + 1) % len;
          out = y * 1.4;
          let pos2 = this.ksW - L * 0.37; while (pos2 < 0) pos2 += len;
          aux = this.ks[Math.floor(pos2) % len] * 1.4;
          break;
        }
        case 12: { // Modal: six resonating modes, from harmonic to bell-like
          const ex = (age < 0.002 ? this.noise() * (1 - age / 0.002) * (0.3 + t) : 0) + bow * BOW_MODAL * this.noise();
          let sum = 0, low = 0;
          modal.forEach((md, k) => {
            const y = md.c * this.ry1[k] - md.r2 * this.ry2[k] + ex * md.amp;
            this.ry2[k] = this.ry1[k]; this.ry1[k] = y;
            sum += y; if (k < 2) low += y;
          });
          out = Math.tanh(sum * 5);
          aux = Math.tanh(low * 5);
          break;
        }
        case 13: { // Bass drum: a sine with a pitch drop and a click
          if (fired) this.ph[0] = 0;
          const fk = f * 0.25 * (1 + h * 5 * Math.exp(-age / 0.012));
          const s = Math.sin(TAU * adv(0, fk / sr)), amp = Math.exp(-age / (0.05 + m * m * 1.4));
          const drive = 1 + t * 5, shaped = Math.tanh(s * drive) / Math.tanh(drive);
          const click = this.noise() * Math.exp(-age / 0.0015) * h * 0.6;
          out = age < 8 ? shaped * amp + click : 0;
          aux = age < 8 ? s * amp : 0;
          break;
        }
        case 14: { // Snare drum: two body modes and a burst of noise
          if (fired) { this.ph[0] = 0; this.ph[1] = 0; }
          const fs = f * 0.75, bodyEnv = Math.exp(-age / (0.03 + m * 0.2)), noiseEnv = Math.exp(-age / (0.05 + m * 0.35));
          const body = (Math.sin(TAU * adv(0, fs / sr)) + 0.6 * Math.sin(TAU * adv(1, (fs * 1.47) / sr))) * bodyEnv;
          svfK(1200 * 2 ** (t * 3.5), 0.8);
          this.svf(0, this.noise());
          const snap = (this.bp + this.hp * 0.5) * noiseEnv * 1.6;
          out = age < 8 ? Math.tanh(body * (1 - h) * 0.9 + snap * (0.3 + h)) : 0;
          aux = age < 8 ? snap : 0;
          break;
        }
        default: { // Hi-hat: six square waves and noise, high-passed
          const fh = f * 1.6;
          let metal = 0;
          [1, 1.342, 1.2312, 1.6532, 1.9523, 2.1523].forEach((r, k) => { metal += adv(k, (fh * r) / sr) < 0.5 ? 1 : -1; });
          const x = metal / 6 * (1 - h) + this.noise() * h;
          svfK(2500 * 2 ** (t * 2.5), 0.7);
          this.svf(0, x);
          const hp = this.hp;
          out = age < 4 ? hp * Math.exp(-age / (0.01 + m * m * 0.5)) * 1.5 : 0;
          aux = age < 8 ? hp * Math.exp(-age / (0.04 + m * m * 1.6)) * 1.5 : 0;
          break;
        }
      }
      // Low-pass gate: while Trig is patched, each trigger opens it and it closes at the Decay rate;
      // Level sets how far it opens. Percussive models have their own envelopes, so Level is their accent.
      let gain = lvl;
      if (!percussive && p.trigOn) { gain *= this.lpg; this.lpg *= lpgDecay; }
      if (percussive) { out *= lvl; aux *= lvl; } else if (p.trigOn || p.levelOn) {
        const a = 1 - Math.exp((-TAU * Math.min(sr * 0.45, 60 * 2 ** (gain * 8.5))) / sr);
        this.lpgLp += a * (out - this.lpgLp);
        out = (out * (1 - p.color) + this.lpgLp * p.color) * gain;
        aux *= gain;
      }
      outL[i] = out * 5;
      outR[i] = aux * 5;
      if (fired || (!percussive && this.lpg > 1e-5) || Math.abs(out) > 1e-5 || Math.abs(aux) > 1e-5) this.hushed = 0; else this.hushed++;
    }
  }

  /** White noise, −1 to 1. */
  private noise() {
    let s = this.seed;
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    this.seed = s >>> 0;
    return (this.seed / 4294967296) * 2 - 1;
  }

  /** State-variable filter number i, with the coefficients set by the last svfK(); fills lp, bp and hp. */
  private svf(i: number, x: number) {
    const g = this.pg, k = this.pk, a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2;
    const v3 = x - this.ic2[i], v1 = a1 * this.ic1[i] + a2 * v3, v2 = this.ic2[i] + a2 * this.ic1[i] + a3 * v3;
    this.ic1[i] = 2 * v1 - this.ic1[i]; this.ic2[i] = 2 * v2 - this.ic2[i];
    this.lp = v2; this.bp = v1; this.hp = x - k * v1 - v2;
  }
}
