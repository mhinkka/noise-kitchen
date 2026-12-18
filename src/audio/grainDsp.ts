// The GRAIN module's signal processing: a granular processor in the spirit of Mutable Instruments
// Clouds. This class must stay self-contained (no imports, no outside names): its source text is also
// loaded on its own into an AudioWorklet.

/** Settings of the granular processor, in the units of the GRAIN module's knobs. */
export interface GrainSettings {
  /** Where grains start, 0–1: 0 is the sound just heard, 1 the oldest sound in the buffer (about 4 s ago). */ pos: number;
  /** Grain length, seconds. */ size: number;
  /** Grains started per second; 0 starts them only from the Trig input. */ density: number;
  /** Grain transposition, semitones. */ pitch: number;
  /** Random scatter of each grain's start, 0–1 of the buffer. */ spray: number;
  /** Random stereo placement of each grain, 0 (centre) to 1 (anywhere from left to right). */ spread: number;
  /** Dry/wet balance, 0 (input only) to 1 (grains only). */ mix: number;
  /** 1 stops recording, so the grains keep playing the sound already in the buffer. */ freeze: number;
}

/**
 * Granular processor. The input is recorded without a break into a 4-second stereo ring buffer; short
 * windowed slices of it (grains) are replayed at a chosen position, length, pitch and rate, and mixed.
 *
 * process() takes seven input channels: left and right audio (±5 V), then the Position (±5 V moves it by
 * half the buffer), Pitch (1 V/oct), Density (each 2.5 V doubles or halves it), Freeze (gate) and Trig
 * (gate: each rising edge starts a grain) voltages. It writes the stereo mix of dry input and grains.
 */
export class GrainDsp {
  /** Current settings; assign fields to change them. */
  p: GrainSettings = { pos: 0.2, size: 0.12, density: 20, pitch: 0, spray: 0.05, spread: 0.5, mix: 1, freeze: 0 };
  /** Set by the host: reports the grains to the panel's display. */
  post?: (msg: object) => void;

  private readonly sr: number;
  /** Recorded input, one buffer per side, and the next sample written. */
  private readonly bufL: Float32Array;
  private readonly bufR: Float32Array;
  private w = 0;
  /** Hann window, sampled: a grain's loudness over its life. */
  private readonly win: Float32Array;
  // Grains, as parallel arrays so nothing is allocated while playing
  private readonly max = 64;
  private readonly live: Uint8Array;
  private readonly at: Float64Array; // read position, samples into the buffer
  private readonly rate: Float32Array; // read speed: 1 plays at the recorded pitch
  private readonly len: Float32Array; // life length, output samples
  private readonly age: Float32Array; // samples played so far
  private readonly gl: Float32Array; // left and right gain, with panning and overlap compensation
  private readonly gr: Float32Array;
  /** Fractional count towards the next grain. */
  private due = 0;
  /** Last level of the Trig input, to find rising edges. */
  private trigHigh = false;
  /** Samples until the next report to the display. */
  private report = 0;

  /** Allocates the buffer and the grain pool for sample rate sr. */
  constructor(sr: number) {
    this.sr = sr;
    const n = Math.ceil(sr * 4);
    this.bufL = new Float32Array(n);
    this.bufR = new Float32Array(n);
    this.win = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) this.win[i] = Math.sin((Math.PI * i) / 1023) ** 2;
    const m = this.max;
    this.live = new Uint8Array(m);
    this.at = new Float64Array(m);
    this.rate = new Float32Array(m);
    this.len = new Float32Array(m);
    this.age = new Float32Array(m);
    this.gl = new Float32Array(m);
    this.gr = new Float32Array(m);
  }

  /** Empties the buffer and stops every grain. */
  clear() {
    this.bufL.fill(0);
    this.bufR.fill(0);
    this.live.fill(0);
  }

  /**
   * Starts a grain, unless all are busy. posCv and pitchCv are the control voltages at this moment.
   * The start lies behind the write head by at least the stretch of buffer the grain will read, so a
   * grain never runs into the sound being recorded, even when it plays faster than real time.
   */
  private spawn(posCv: number, pitchCv: number) {
    let g = -1;
    for (let i = 0; i < this.max; i++) if (!this.live[i]) { g = i; break; }
    if (g < 0) return;
    const p = this.p, n = this.bufL.length;
    const rate = 2 ** ((p.pitch + pitchCv * 12) / 12);
    const len = Math.max(16, p.size * this.sr);
    const reach = len * Math.max(1, rate) + 64; // buffer samples the grain will read
    const room = n - reach - 64;
    const pos = Math.min(1, Math.max(0, p.pos + posCv / 10 + (Math.random() * 2 - 1) * p.spray));
    this.at[g] = (this.w - reach - pos * room + 2 * n) % n;
    this.rate[g] = rate;
    this.len[g] = len;
    this.age[g] = 0;
    // Equal-power pan, and a level that makes the cloud about as loud as the input. Overlapping grains
    // add up like noise (by the square root of how many overlap), and the window's RMS level is about
    // 0.6, hence 1.6 / √overlap; sparse grains are capped so a lone grain is not much louder than the input.
    const pan = 0.5 + (Math.random() - 0.5) * p.spread;
    const overlap = p.density * p.size;
    const level = Math.min(1.25, 1.6 / Math.sqrt(Math.max(1e-3, overlap)));
    this.gl[g] = Math.cos(pan * Math.PI / 2) * level * Math.SQRT2;
    this.gr[g] = Math.sin(pan * Math.PI / 2) * level * Math.SQRT2;
    this.live[g] = 1;
  }

  /** Processes one block. See the class comment for the channels. */
  process(ins: ArrayLike<Float32Array>, outL: Float32Array, outR: Float32Array) {
    const p = this.p, n = this.bufL.length, N = outL.length;
    const inL = ins[0], inR = ins[1], posIn = ins[2], pitchIn = ins[3], densIn = ins[4], frzIn = ins[5], trigIn = ins[6];
    const winMax = this.win.length - 1;
    for (let i = 0; i < N; i++) {
      const l = inL ? inL[i] : 0, r = inR ? inR[i] : l;
      const frozen = p.freeze >= 0.5 || (frzIn ? frzIn[i] >= 1 : false);
      if (!frozen) {
        this.bufL[this.w] = l;
        this.bufR[this.w] = r;
        this.w = (this.w + 1) % n;
      }
      const posCv = posIn ? posIn[i] : 0, pitchCv = pitchIn ? pitchIn[i] : 0;
      // Grains from the clock of the Density knob, and from rising edges at Trig
      const dens = p.density * 2 ** ((densIn ? densIn[i] : 0) / 2.5);
      this.due += dens / this.sr;
      if (this.due >= 1) {
        this.due -= 1 + (Math.random() - 0.5) * 0.3; // a little irregularity avoids a buzz at high density
        this.spawn(posCv, pitchCv);
      }
      const t = trigIn ? trigIn[i] : 0;
      if (!this.trigHigh && t >= 1) { this.trigHigh = true; this.spawn(posCv, pitchCv); }
      else if (this.trigHigh && t <= 0.1) this.trigHigh = false;
      // Play every live grain: a linear-interpolated read, shaped by the window
      let wl = 0, wr = 0;
      for (let g = 0; g < this.max; g++) {
        if (!this.live[g]) continue;
        const x = this.at[g], i0 = Math.floor(x), f = x - i0, i1 = i0 + 1 === n ? 0 : i0 + 1;
        const sl = this.bufL[i0] + (this.bufL[i1] - this.bufL[i0]) * f;
        const sr = this.bufR[i0] + (this.bufR[i1] - this.bufR[i0]) * f;
        const e = this.win[Math.min(winMax, Math.floor((this.age[g] / this.len[g]) * winMax))];
        wl += sl * e * this.gl[g];
        wr += sr * e * this.gr[g];
        let nx = x + this.rate[g];
        if (nx >= n) nx -= n;
        this.at[g] = nx;
        if (++this.age[g] >= this.len[g]) this.live[g] = 0;
      }
      outL[i] = l * (1 - p.mix) + wl * p.mix;
      outR[i] = r * (1 - p.mix) + wr * p.mix;
    }
    // About 30 times a second, tell the panel where the grains are: 0 = newest sound, 1 = oldest
    this.report -= N;
    if (this.report <= 0 && this.post) {
      this.report = this.sr / 30;
      const g: number[] = [];
      for (let k = 0; k < this.max; k++) {
        if (!this.live[k]) continue;
        const back = ((this.w - this.at[k] + n) % n) / n;
        g.push(Math.round(back * 1000) / 1000, Math.round(Math.sin(Math.PI * this.age[k] / this.len[k]) * 100) / 100);
      }
      this.post({ g, frozen: p.freeze >= 0.5 || (frzIn ? frzIn[N - 1] >= 1 : false) });
    }
  }
}
