// Shared base for modules with four waveform outputs at one frequency (VCO and LFO).
import { AudioModule, AudioHost } from './AudioModule';

const WAVES: [port: string, type: OscillatorType][] = [['sin', 'sine'], ['tri', 'triangle'], ['saw', 'sawtooth'], ['sqr', 'square']];

/** Peak output of every waveform at full amplitude, in volts. */
const PEAK = 5;
/**
 * Browsers scale the built-in saw and square down so their ripple at each jump fits in ±1, which
 * leaves the waves themselves at about ±0.85. This gain (the Gibbs overshoot) restores them to ±1.
 */
const JUMP_WAVE_LEVEL = 1.179;

/**
 * Four oscillators (sine, triangle, saw, square) running at the same frequency, each on its own
 * output port at ±5 V. Subclasses set the frequency and amplitude and may modulate the oscillators' detune.
 */
export abstract class OscillatorBank extends AudioModule {
  private oscs: OscillatorNode[] = [];
  private readonly amps: GainNode[] = [];
  /** Where each oscillator connects (its output level, or the gain that restores full level). */
  private readonly dests: AudioNode[] = [];
  /** Control signals connected to every oscillator's detune. */
  private readonly detuneSources: AudioNode[] = [];
  private hz = 440;

  /**
   * Whether saw and square run at the full ±5 V (true) or at the browser's slightly lower built-in
   * level (false). Subclasses whose outputs are read as voltages, like the LFO, set it to true.
   */
  protected static readonly fullLevelJumps: boolean = false;

  /** Builds the four oscillators and their output ports. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    const fullLevel = (new.target as typeof OscillatorBank).fullLevelJumps;
    for (const [port, type] of WAVES) {
      const o = this.own(new OscillatorNode(this.ctx, { type }));
      const a = this.output(port, this.gain(PEAK));
      const jumps = type === 'sawtooth' || type === 'square';
      const dest = fullLevel && jumps ? this.gain(JUMP_WAVE_LEVEL) : a;
      if (dest !== a) dest.connect(a);
      o.connect(dest);
      this.oscs.push(o);
      this.amps.push(a);
      this.dests.push(dest);
    }
  }

  /**
   * Sets the frequency of all four oscillators, in hertz. It changes at once, without a glide: the waves
   * carry on from where they are, so the change cannot click. A glide would also be costly in Firefox,
   * which, while a frequency is scheduled to change, rebuilds the triangle, saw and square waves on every
   * sample: at LFO rates that took about 40% of the audio budget per wave.
   */
  protected setFrequency(hz: number) {
    this.hz = hz;
    for (const o of this.oscs) this.setNow(o.frequency, hz);
  }

  /**
   * Restarts every wave from the start of its cycle at time t. A running oscillator's phase cannot
   * be moved, so new ones take over at t and the old ones stop there.
   */
  protected restart(t: number) {
    t = Math.max(t, this.ctx.currentTime);
    const next = WAVES.map(([, type], i) => {
      const o = this.own(new OscillatorNode(this.ctx, { type, frequency: this.hz }), false);
      for (const src of this.detuneSources) src.connect(o.detune);
      o.connect(this.dests[i]);
      o.start(t);
      const old = this.oscs[i];
      old.stop(t);
      old.onended = () => { old.disconnect(); this.disown(old); };
      return o;
    });
    this.oscs = next;
  }

  /** Sets the output level of all four waveforms, 0–1 of full scale. */
  protected setAmplitude(level: number) {
    for (const a of this.amps) this.smooth(a.gain, level * PEAK);
  }

  /**
   * Adds a signal to all four waveforms before the output level is applied, in units of the
   * waveform's peak: 1 shifts each wave up by its own height (±5 V becomes 0–10 V at full amplitude).
   */
  protected addToWaves(source: AudioNode) {
    for (const a of this.amps) source.connect(a);
  }

  /** Connects a control signal, in cents, to the detune of all four oscillators. */
  protected modulateDetune(source: AudioNode) {
    this.detuneSources.push(source);
    for (const o of this.oscs) source.connect(o.detune);
  }
}
