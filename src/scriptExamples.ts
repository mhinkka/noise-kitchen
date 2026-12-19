// Example scripts: offered in the SCRIPT module's code editor, and the same code packaged as the
// example module library ("Noise Kitchen examples"), installable from the Libraries dialog. Each
// script reads knobs a, b, c, d (0–1 on SCRIPT), so it runs the same in both.
import type { LibraryModule, ModuleLibrary } from './core/moduleLibraryFile';
import { STARTER_SCRIPT } from './core/scriptCode';

/** A script for the editor's Examples list. */
export interface ScriptExample { name: string; code: string }

const SINE = `// Sine oscillator. In 1: pitch, 1 V per octave, 0 V = C4.
// A: tune ±1 octave, B: level.
class {
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.phase = 0;
  }

  process(ins, outs, knobs) {
    const pitch = ins[0], out = outs[0];
    for (let i = 0; i < out.length; i++) {
      const hz = 261.63 * Math.pow(2, pitch[i] + (knobs.a - 0.5) * 2);
      this.phase += hz / this.sr;
      this.phase -= Math.floor(this.phase);
      out[i] = Math.sin(2 * Math.PI * this.phase) * 5 * knobs.b;
    }
  }

  reset() { this.phase = 0; }
}`;

const CRUSH = `// Bit crusher. In 1 → Out 1.
// A: bit depth (1–12 bits), B: sample-rate reduction, C: dry/wet mix.
class {
  constructor() {
    this.held = 0;
    this.count = 0;
  }

  process(ins, outs, knobs) {
    const input = ins[0], out = outs[0];
    const steps = Math.pow(2, Math.round(knobs.a * 11));        // 1 … 2048 levels per 5 V
    const hold = 1 + Math.round(knobs.b * knobs.b * 63);        // keep each sample 1 … 64 times
    for (let i = 0; i < out.length; i++) {
      if (++this.count >= hold) {
        this.count = 0;
        this.held = Math.round(input[i] / 5 * steps) / steps * 5;
      }
      out[i] = input[i] + (this.held - input[i]) * knobs.c;
    }
  }

  reset() { this.held = 0; this.count = 0; }
}`;

const PLUCK = `// Plucked string (Karplus-Strong). In 1: pitch, 1 V per octave. In 2: a gate that plucks.
// A: decay, B: brightness, C: level.
class {
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.buf = new Float32Array(Math.ceil(sampleRate / 20));   // long enough for 20 Hz
    this.len = 100;
    this.pos = 0;
    this.last = 0;
    this.gate = false;
    this.seed = 22222;     // for the noise of a pluck
    this.loud = 0;         // samples left before the string is surely silent
  }

  // Fills one period of the string with noise. A quick integer generator is used instead of
  // Math.random(), which matters when the gate is fast or noisy.
  pluck(pitch) {
    const hz = 261.63 * Math.pow(2, pitch);
    const len = Math.max(2, Math.min(this.buf.length, Math.round(this.sr / hz)));
    const buf = this.buf;
    let s = this.seed;
    for (let i = 0; i < len; i++) {
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5;               // xorshift: 32-bit pseudo-random
      buf[i] = (s | 0) / 2147483648;                          // -1 … 1
    }
    this.seed = s;
    this.len = len;
    this.pos = 0;
    this.loud = this.sr / 4;                                  // first check for silence
  }

  process(ins, outs, knobs) {
    const pitch = ins[0], gate = ins[1], out = outs[0], n = out.length;
    const feedback = 0.9 + 0.0999 * Math.sqrt(knobs.a);
    const bright = 0.05 + 0.95 * knobs.b;
    const level = 5 * knobs.c;

    // A silent string with no new pluck in this block: nothing to compute
    if (this.loud <= 0) {
      let rises = false;
      for (let i = 0; i < n; i++) { const high = gate[i] >= 1; if (high && !this.gate) { rises = true; break; } this.gate = high; }
      if (!rises) { out.fill(0); return; }
    }

    // The string's state lives in locals while the block runs: faster than object properties
    const buf = this.buf;
    let pos = this.pos, len = this.len, last = this.last, was = this.gate;
    for (let i = 0; i < n; i++) {
      const high = gate[i] >= 1;
      if (high && !was) {
        this.pluck(pitch[i]);
        pos = 0; len = this.len;
      }
      was = high;
      const x = buf[pos];
      last += (x - last) * bright;                            // a gentle low-pass in the loop
      buf[pos] = last * feedback;
      if (++pos >= len) pos = 0;
      out[i] = x * level;
    }
    // Far below hearing, round to zero: tiny "denormal" numbers are very slow on many processors
    if (last < 1e-15 && last > -1e-15) last = 0;
    this.pos = pos; this.last = last; this.gate = was;

    // Every quarter of a second, see whether the string has died away
    this.loud -= n;
    if (this.loud <= 0) this.loud = this.quiet(len) ? 0 : this.sr / 4;
  }

  // Whether the whole string is too quiet to hear (and clears it to exact zeros)
  quiet(len) {
    const buf = this.buf;
    for (let i = 0; i < len; i++) if (buf[i] > 1e-6 || buf[i] < -1e-6) return false;
    buf.fill(0, 0, len);
    this.last = 0;
    return true;
  }

  reset() { this.buf.fill(0); this.last = 0; this.loud = 0; }
}`;

const DRIFT = `// Random voltages, no input needed.
// A: rate (0.1–20 steps a second), B: glide, C: depth.
// Out 1: the gliding voltage, ±5 V at full depth. Out 2: a 10 V trigger on every new step.
class {
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.t = 1;
    this.target = 0;
    this.v = 0;
    this.trig = 0;
  }

  process(ins, outs, knobs) {
    const out = outs[0], trig = outs[1];
    const rate = 0.1 * Math.pow(200, knobs.a);
    const glide = Math.exp(-1 / (this.sr * (0.0005 + knobs.b * knobs.b * 2)));
    for (let i = 0; i < out.length; i++) {
      this.t += rate / this.sr;
      if (this.t >= 1) {
        this.t -= 1;
        this.target = Math.random() * 2 - 1;
        this.trig = Math.round(this.sr * 0.005);
      }
      this.v = this.target + (this.v - this.target) * glide;
      out[i] = this.v * 5 * knobs.c;
      trig[i] = this.trig > 0 ? 10 : 0;
      if (this.trig > 0) this.trig--;
    }
  }

  reset() { this.v = 0; this.t = 1; }
}`;

/** A morphing oscillator with four outputs: used by the "Script oscillator" preset. */
export const MORPH_OSC = `// Morphing oscillator with a detuned twin, a sub-oscillator and four outputs.
// In 1: pitch (1 V per octave, 0 V = C4). In 2: FM (±5 V moves the pitch ±D × 2 octaves).
// In 3: shape CV (±5 V adds ±1 to knob B's travel). In 4: sync (a rising gate restarts the waves).
// A: tune ±1 octave. B: shape, sine → triangle → saw → square. C: detune of the twin. D: FM depth.
// Out 1: the morphing wave. Out 2: a square one octave down. Out 3: sine. Out 4: square.
class {
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.ph1 = 0;          // main oscillator
    this.ph2 = 0;          // detuned twin: in phase at first, then it drifts and beats
    this.sub = 0;          // sub-oscillator, half the frequency
    this.sync = false;
  }

  // PolyBLEP: smooths the jump of a saw or square at phase 0, so high notes do not alias
  blep(t, dt) {
    if (t < dt) { t /= dt; return t + t - t * t - 1; }
    if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
    return 0;
  }

  // One sample of the wave at phase ph, shape s from 0 (sine) to 3 (square)
  wave(ph, dt, s) {
    const sine = Math.sin(2 * Math.PI * ph);
    const tri = 1 - 4 * Math.abs(ph - 0.5);
    const saw = 2 * ph - 1 - this.blep(ph, dt);
    const sqr = (ph < 0.5 ? 1 : -1) + this.blep(ph, dt) - this.blep((ph + 0.5) % 1, dt);
    const w = [sine, tri, saw, sqr];
    const k = Math.min(2, Math.floor(s)), f = s - k;
    return w[k] + (w[k + 1] - w[k]) * f;
  }

  process(ins, outs, knobs) {
    const [pitch, fm, shapeCv, sync] = ins;
    const [morph, subOut, sineOut, sqrOut] = outs;
    const twin = Math.pow(2, (knobs.c * knobs.c * 50) / 1200);   // up to 50 cents sharp
    const mix = knobs.c > 0.001 ? 0.5 : 0;
    for (let i = 0; i < morph.length; i++) {
      const high = sync[i] >= 1;
      if (high && !this.sync) { this.ph1 = 0; this.ph2 = 0; this.sub = 0; }
      this.sync = high;

      const oct = pitch[i] + (knobs.a - 0.5) * 2 + fm[i] / 5 * knobs.d * 2;
      const hz = Math.min(this.sr * 0.45, 261.63 * Math.pow(2, oct));
      const dt1 = hz / this.sr, dt2 = dt1 * twin;
      const s = Math.max(0, Math.min(3, knobs.b * 3 + shapeCv[i] / 5 * 3));

      const one = this.wave(this.ph1, dt1, s), two = this.wave(this.ph2, dt2, s);
      morph[i] = 5 * (one * (1 - mix) + two * mix);
      sineOut[i] = 5 * Math.sin(2 * Math.PI * this.ph1);
      sqrOut[i] = 5 * ((this.ph1 < 0.5 ? 1 : -1) + this.blep(this.ph1, dt1) - this.blep((this.ph1 + 0.5) % 1, dt1));
      subOut[i] = 5 * ((this.sub < 0.5 ? 1 : -1) + this.blep(this.sub, dt1 / 2) - this.blep((this.sub + 0.5) % 1, dt1 / 2));

      this.ph1 += dt1; this.ph1 -= Math.floor(this.ph1);
      this.ph2 += dt2; this.ph2 -= Math.floor(this.ph2);
      this.sub += dt1 / 2; this.sub -= Math.floor(this.sub);
    }
  }

  reset() { this.ph1 = 0; this.ph2 = 0; this.sub = 0; }
}`;

/** A multimode filter with four outputs: used by the "Script filter" preset. */
export const MULTI_FILTER = `// Multimode filter: a state-variable filter with four outputs at once.
// In 1: audio. In 2: cutoff CV, 1 V per octave, scaled by D. In 3: resonance CV (+5 V adds the
// whole range). In 4: a second audio input, mixed with In 1.
// A: cutoff, 20 Hz – 20 kHz. B: resonance, up to the edge of ringing. C: drive into the filter.
// D: how much In 2 moves the cutoff (full: 1 V per octave).
// Out 1: low-pass. Out 2: band-pass. Out 3: high-pass. Out 4: notch.
class {
  constructor(sampleRate) {
    this.sr = sampleRate;
    this.ic1 = 0;   // the filter's two integrators
    this.ic2 = 0;
  }

  process(ins, outs, knobs) {
    const [inA, cutCv, resCv, inB] = ins;
    const [lp, bp, hp, notch] = outs;
    const base = Math.log2(20) + knobs.a * Math.log2(1000);       // knob A in octaves above 1 Hz
    const drive = 1 + knobs.c * 9;
    const gain = 1 / Math.tanh(drive * 0.4);                       // keeps the level steady as drive rises
    for (let i = 0; i < lp.length; i++) {
      const fc = Math.min(this.sr * 0.45, Math.pow(2, base + cutCv[i] * knobs.d));
      const res = Math.max(0, Math.min(0.98, knobs.b + resCv[i] / 5));
      const g = Math.tan(Math.PI * fc / this.sr), k = 2 - 2 * res;
      const a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2;

      // Soft-clipped input, in units of 5 V
      const x = Math.tanh((inA[i] + inB[i]) / 5 * drive * 0.4) * gain;

      // One step of the trapezoidal state-variable filter (after Andrew Simper, Cytomic)
      const v3 = x - this.ic2;
      const v1 = a1 * this.ic1 + a2 * v3;
      const v2 = this.ic2 + a2 * this.ic1 + a3 * v3;
      this.ic1 = 2 * v1 - this.ic1;
      this.ic2 = 2 * v2 - this.ic2;

      const high = x - k * v1 - v2;
      lp[i] = 5 * v2;
      bp[i] = 5 * v1;
      hp[i] = 5 * high;
      notch[i] = 5 * (v2 + high);
    }
  }

  reset() { this.ic1 = 0; this.ic2 = 0; }
}`;

/** The scripts in the code editor's Examples list, the starter first. */
export const SCRIPT_EXAMPLES: ScriptExample[] = [
  { name: 'Starter: In 1 to Out 1, scaled by A', code: STARTER_SCRIPT },
  { name: 'Sine oscillator', code: SINE },
  { name: 'Bit crusher', code: CRUSH },
  { name: 'Plucked string', code: PLUCK },
  { name: 'Random voltages', code: DRIFT },
  { name: 'Morphing oscillator (four outputs)', code: MORPH_OSC },
  { name: 'Multimode filter (four outputs)', code: MULTI_FILTER },
];

/** A 0–1 knob shown as a percentage. */
const pctKnob = (id: string, label: string, def: number) => ({ id, label, min: 0, max: 1, def, unit: '%' as const });

/** The example module library: the examples above as modules with named knobs and jacks. */
export const EXAMPLE_LIBRARY: ModuleLibrary = {
  name: 'Noise Kitchen examples',
  description: 'Four small modules written as code, to play with and to learn from: export the library to read their code.',
  modules: [
    {
      id: 'crush', name: 'CRUSH', full: 'Bit crusher', family: 'fx',
      params: [pctKnob('a', 'Bits', 0.4), pctKnob('b', 'Rate', 0.3), pctKnob('c', 'Mix', 1)],
      inputs: [{ id: 'in', label: 'In', kind: 'audio' }], outputs: [{ id: 'out', label: 'Out', kind: 'audio' }],
      doc: {
        purpose: 'Lo-fi grit: fewer bits and a lower sample rate.',
        about: 'Rounds the signal to fewer levels and holds each sample for longer, for the crunchy sound of old samplers and game consoles.',
        params: { a: 'Bit depth, from 1 bit (harsh) to 12 bits (nearly clean).', b: 'Sample-rate reduction: holds each sample for up to 64 samples, adding aliasing.', c: 'Mix of the dry and crushed signal.' },
        inputs: { in: 'The signal to crush.' }, outputs: { out: 'The crushed signal.' },
        usage: ['Put it after a VCO or a drum and turn Bits down.'],
      },
      code: CRUSH,
    },
    {
      id: 'pluck', name: 'PLUCK', full: 'Plucked string', family: 'source',
      params: [pctKnob('a', 'Decay', 0.6), pctKnob('b', 'Bright', 0.5), pctKnob('c', 'Level', 0.8)],
      inputs: [{ id: 'pitch', label: 'V/Oct', kind: 'cv' }, { id: 'gate', label: 'Gate', kind: 'gate' }],
      outputs: [{ id: 'out', label: 'Out', kind: 'audio' }],
      doc: {
        purpose: 'A plucked string: plays a note on every gate.',
        about: 'The Karplus-Strong string: a burst of noise circulating in a short delay line, filtered a little on each pass, so it rings like a plucked string.',
        params: { a: 'How long the string rings.', b: 'Brightness: low is a muted, nylon-like pluck, high a bright steel string.', c: 'Output level.' },
        inputs: { pitch: 'Pitch, 1 V per octave; 0 V is C4. Read at the moment of each pluck.', gate: 'Each rising gate plucks the string.' },
        outputs: { out: 'The string.' },
        usage: ['Patch KEYS V/Oct and Gate, or a SEQ and a CLOCK, into V/Oct and Gate.'],
      },
      code: PLUCK,
    },
    {
      id: 'drift', name: 'DRIFT', full: 'Random voltages', family: 'mod',
      params: [pctKnob('a', 'Rate', 0.4), pctKnob('b', 'Glide', 0.4), pctKnob('c', 'Depth', 0.5)],
      inputs: [], outputs: [{ id: 'cv', label: 'CV', kind: 'cv' }, { id: 'trig', label: 'Trig', kind: 'gate' }],
      doc: {
        purpose: 'Wandering random voltages, with a trigger on every step.',
        about: 'Picks a new random level at a steady rate and glides to it, for slow drift or jumpy stepped randomness.',
        params: { a: 'Steps per second, from 0.1 to 20.', b: 'Glide time between levels: none at the left, up to about 2 s.', c: 'Depth: ±5 V at full.' },
        inputs: {}, outputs: { cv: 'The random voltage.', trig: 'A short trigger on every new level.' },
        usage: ['Patch CV into a filter cutoff for slow movement, or Trig into an envelope for random rhythms.'],
      },
      code: DRIFT,
    },
    {
      id: 'sine', name: 'SINE', full: 'Sine oscillator', family: 'source',
      params: [pctKnob('a', 'Tune', 0.5), pctKnob('b', 'Level', 0.8)],
      inputs: [{ id: 'pitch', label: 'V/Oct', kind: 'cv' }], outputs: [{ id: 'out', label: 'Out', kind: 'audio' }],
      doc: {
        purpose: 'The simplest oscillator: a pure sine wave.',
        about: 'A sine wave at the pitch of its V/Oct input. Short enough to read in one go: a good start for your own modules.',
        params: { a: 'Tuning, ±1 octave around C4.', b: 'Output level.' },
        inputs: { pitch: 'Pitch, 1 V per octave; 0 V is C4.' }, outputs: { out: 'The sine wave, ±5 V at full level.' },
        usage: ['Patch KEYS V/Oct into V/Oct and Out through a VCA to AUDIO.'],
      },
      code: SINE,
    },
  ] satisfies LibraryModule[],
};
