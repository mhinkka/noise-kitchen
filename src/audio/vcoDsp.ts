// VCO processor: sine, triangle, saw and pulse at one frequency, with pulse width and hard sync.
// Saw and pulse are band-limited with PolyBLEP: every jump in the wave is smoothed over the two
// samples around it, which removes most of the aliasing a naive jump would fold back. To place the
// first half of that smoothing before a jump found in the current sample, the output runs one sample late.

/** Oscillator processor. Settings: hz (base frequency), fm (FM amount), pw (pulse width 0–1), pwm (PW CV amount), sine (0 leaves the sine out, which saves a third of the work). */
export class VcoDsp {
  p = { hz: 261.63, fm: 0, pw: 0.5, pwm: 0, sine: 1 };
  private phase = 0;
  private hz = 261.63;
  private lastSync = 0;
  /** Each wave's previous sample, still open for the first half of a jump's smoothing. */
  private held = [0, 0, 0, 0];
  private readonly sr: number;
  private readonly glide: number;

  constructor(sampleRate: number) {
    this.sr = sampleRate;
    this.glide = 1 - Math.exp(-1 / (0.005 * sampleRate));
  }

  clear() { this.phase = 0; this.held = [0, 0, 0, 0]; }

  /** Inputs: V/Oct, FM, PW CV, Sync. Outputs: sine, triangle (outL, outR), saw, pulse (more). */
  process(ins: ArrayLike<Float32Array>, outL: Float32Array, outR: Float32Array, more: Float32Array[]) {
    const voct = ins[0], fm = ins[1], pwIn = ins[2], sync = ins[3];
    const sin = outL, tri = outR, saw = more[0], pul = more[1];
    // Kept inside the class: the processor is loaded into the audio worklet on its own.
    const JUMP_LEVEL = 0.848; // saw and pulse relative to sine and triangle, as the browser's built-in waves had
    const PEAK = 5; // volts
    const p = this.p, sr = this.sr, maxHz = sr * 0.45;
    const held = this.held, sine = p.sine >= 0.5;
    let lastV = 0, ratio = 1; // the pitch input, and how far it moves the frequency
    let phase = this.phase, hz = this.hz, lastSync = this.lastSync;
    for (let i = 0; i < sin.length; i++) {
      hz += (p.hz - hz) * this.glide;
      const v = (voct ? voct[i] : 0) + (fm ? fm[i] * p.fm : 0);
      // Most pitches stand still for a whole note, so the power is worked out again only when they move
      if (v !== lastV) { lastV = v; ratio = Math.pow(2, Number.isFinite(v) ? Math.max(-12, Math.min(12, v)) : 0); }
      const f = Math.min(maxHz, Math.max(0.01, hz * ratio));
      const inc = f / sr;
      const cv = pwIn ? pwIn[i] : 0;
      const pw = Math.min(0.98, Math.max(0.02, p.pw + (Number.isFinite(cv) ? cv : 0) / 10 * p.pwm));
      // Jumps found in this sample: [samples since the jump (0–1), saw height, pulse height]
      let jSaw = 0, dSaw = 0, jPul1 = 0, dPul1 = 0, jPul2 = 0, dPul2 = 0;
      const s = sync ? sync[i] : 0;
      if (lastSync < 0 && s >= 0 && s !== lastSync) {
        // Hard sync: restart the cycle where the master crossed zero, part-way through this sample
        const d = s / (s - lastSync);
        let pc = phase + inc * (1 - d);
        pc -= Math.floor(pc);
        jSaw = -2 * pc; dSaw = d;
        jPul1 = 1 - (pc < pw ? 1 : -1); dPul1 = d;
        phase = inc * d;
        if (phase >= pw) { jPul2 = -2; dPul2 = (phase - pw) / inc; }
      } else {
        const next = phase + inc;
        if (phase < pw && next >= pw) { jPul2 = -2; dPul2 = (next - pw) / inc; }
        if (next >= 1) {
          phase = next - 1;
          jSaw = -2; dSaw = phase / inc;
          jPul1 = 2; dPul1 = phase / inc;
          if (phase >= pw) { jPul2 = -2; dPul2 = (phase - pw) / inc; }
        } else phase = next;
      }
      lastSync = s;
      // Naive waves at the new phase, then the two halves of each jump's smoothing
      let ySaw = 2 * phase - 1, yPul = phase < pw ? 1 : -1;
      if (jSaw) { held[2] += jSaw / 2 * dSaw * dSaw; ySaw -= jSaw / 2 * (1 - dSaw) * (1 - dSaw); }
      if (jPul1) { held[3] += jPul1 / 2 * dPul1 * dPul1; yPul -= jPul1 / 2 * (1 - dPul1) * (1 - dPul1); }
      if (jPul2) { held[3] += jPul2 / 2 * dPul2 * dPul2; yPul -= jPul2 / 2 * (1 - dPul2) * (1 - dPul2); }
      sin[i] = held[0] * PEAK;
      tri[i] = held[1] * PEAK;
      if (saw) saw[i] = held[2] * PEAK * JUMP_LEVEL;
      if (pul) pul[i] = (held[3] - (2 * pw - 1)) * PEAK * JUMP_LEVEL; // without the DC a narrow pulse carries
      held[0] = sine ? Math.sin(2 * Math.PI * phase) : 0;
      held[1] = phase < 0.5 ? 4 * phase - 1 : 3 - 4 * phase;
      held[2] = ySaw;
      held[3] = yPul;
    }
    this.phase = phase; this.hz = hz; this.lastSync = lastSync;
  }
}
