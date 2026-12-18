// KICK, SNARE and HAT: three analog-style drum voices, each with Tune, Decay and Snap knobs, a Trig
// input, a Tune CV input (1 V per octave, read at each hit) and an audio output.
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { hz, param, pct, port, sec } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { useAudio } from '../ui/context';
import { Grow, Ins, J, K, Knobs, Led, Outs, PortRow } from '../ui/controls';
import { moduleColor } from '../core/moduleGroups';

/** One second of white noise per audio context, shared by every drum. */
const NOISE = new WeakMap<BaseAudioContext, AudioBuffer>();
function noiseBuffer(ctx: BaseAudioContext) {
  let b = NOISE.get(ctx);
  if (!b) {
    b = new AudioBuffer({ length: ctx.sampleRate, sampleRate: ctx.sampleRate });
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    NOISE.set(ctx, b);
  }
  return b;
}

/** What every drum shares: the jacks, the hit light, and nodes made for one hit that remove themselves when done. */
abstract class DrumAudio extends AudioModule {
  protected readonly out: GainNode;
  private readonly tuneIn: AnalyserNode;
  private readonly probe = new Float32Array(1);
  private lastHit = -1;

  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.out = this.output('out', this.gain(1));
    this.tuneIn = this.analyser(this.input('tune'), 32);
    this.gateInput('trig', (on, t) => {
      if (!on) return;
      t = Math.max(t, this.ctx.currentTime + 0.002);
      this.lastHit = t;
      this.hit(t, 2 ** this.tuneCv());
    });
  }

  /** How bright the hit light is now: 1 at a hit, fading over a tenth of a second. */
  flash() {
    const dt = this.ctx.currentTime - this.lastHit;
    return this.lastHit < 0 || dt < 0 ? 0 : Math.exp(-dt / 0.08);
  }

  /** Plays one hit at time t, with the tuning multiplied by ratio (from the Tune input). */
  protected abstract hit(t: number, ratio: number): void;

  /** The voltage on the Tune input now. */
  private tuneCv() {
    this.tuneIn.getFloatTimeDomainData(this.probe);
    const v = this.probe[0] || 0;
    return Math.max(-4, Math.min(4, v));
  }

  /** Starts src at t and stops it at end, cleaning up src and the nodes after it when it stops. */
  protected play(src: AudioScheduledSourceNode, t: number, end: number, after: AudioNode[]) {
    this.own(src, false);
    after.forEach(n => this.own(n, false));
    src.start(t);
    src.stop(end);
    src.onended = () => { this.disown(src); after.forEach(n => { this.disown(n); try { n.disconnect(); } catch { /* gone */ } }); };
  }

  /** An envelope on g: up in 1 ms to peak at t, then an exponential fall with time constant tau. */
  protected strike(g: AudioParam, t: number, peak: number, tau: number) {
    g.cancelScheduledValues(t);
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(peak, t + 0.001);
    g.setTargetAtTime(0, t + 0.001, tau);
  }

  /** A noise source starting at a random point of the shared buffer. */
  protected noise() {
    return new AudioBufferSourceNode(this.ctx, { buffer: noiseBuffer(this.ctx), loop: true, loopStart: 0, loopEnd: 1 });
  }
}

// ── KICK ────────────────────────────────────────────────────────────────

/** Kick: a sine that starts high and drops to the Tune pitch, plus a short click. */
class KickAudio extends DrumAudio {
  protected hit(t: number, ratio: number) {
    const f = this.params.tune * ratio, snap = this.params.snap, decay = this.params.decay, end = t + decay * 1.6 + 0.05;
    const osc = new OscillatorNode(this.ctx, { frequency: f });
    const amp = new GainNode(this.ctx, { gain: 0 });
    // The pitch sweep: Snap makes it start higher and drop faster, for a harder attack
    osc.frequency.setValueAtTime(f * (1.6 + 6 * snap), t);
    osc.frequency.exponentialRampToValueAtTime(f, t + 0.012 + 0.05 * (1 - snap));
    osc.frequency.exponentialRampToValueAtTime(f * 0.8, end);
    this.strike(amp.gain, t, 4.5, decay / 4);
    osc.connect(amp).connect(this.out);
    this.play(osc, t, end, [amp]);
    if (snap > 0.02) {
      // The beater's click: a few milliseconds of bright noise
      const n = this.noise(), hp = new BiquadFilterNode(this.ctx, { type: 'highpass', frequency: 1500 }), g = new GainNode(this.ctx, { gain: 0 });
      this.strike(g.gain, t, 2.5 * snap, 0.0025);
      n.connect(hp).connect(g).connect(this.out);
      this.play(n, t, t + 0.03, [hp, g]);
    }
  }
}

// ── SNARE ───────────────────────────────────────────────────────────────

/** Snare: two tuned partials for the drum's body and high-passed noise for the snare wires. */
class SnareAudio extends DrumAudio {
  protected hit(t: number, ratio: number) {
    const f = this.params.tune * ratio, snap = this.params.snap, decay = this.params.decay, end = t + decay * 1.6 + 0.05;
    const body = new GainNode(this.ctx, { gain: 0 });
    this.strike(body.gain, t, 2.6 * (1 - 0.5 * snap), decay / 6);
    body.connect(this.out);
    const parts = [[1, 'triangle'], [1.48, 'sine']] as const;
    const oscs = parts.map(([m, type]) => {
      const o = new OscillatorNode(this.ctx, { type, frequency: f * m });
      o.frequency.setValueAtTime(f * m * 1.3, t);
      o.frequency.exponentialRampToValueAtTime(f * m, t + 0.02);
      o.connect(body);
      return o;
    });
    oscs.forEach((o, i) => this.play(o, t, end, i === 0 ? [body] : []));
    // Snap: how loud and bright the snare wires are
    const n = this.noise();
    const hp = new BiquadFilterNode(this.ctx, { type: 'highpass', frequency: 900 + 1200 * snap });
    const peak = new BiquadFilterNode(this.ctx, { type: 'peaking', frequency: 5000, Q: 0.8, gain: 4 });
    const wires = new GainNode(this.ctx, { gain: 0 });
    this.strike(wires.gain, t, 0.5 + 3.5 * snap, decay / 4);
    n.connect(hp).connect(peak).connect(wires).connect(this.out);
    this.play(n, t, end, [hp, peak, wires]);
  }
}

// ── HAT ─────────────────────────────────────────────────────────────────

/** The six square-wave partials of the classic analog hi-hat, in hertz at Tune ×1. */
const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800];

/** Hi-hat: six detuned square waves and noise, band-passed high, with a short envelope. */
class HatAudio extends DrumAudio {
  private readonly oscs: OscillatorNode[];
  private readonly metal: GainNode;
  private readonly hiss: GainNode;
  private readonly env: GainNode;

  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.metal = this.gain(0);
    this.hiss = this.gain(0);
    this.env = this.gain(0);
    const bp = this.own(new BiquadFilterNode(this.ctx, { type: 'bandpass', frequency: 10000, Q: 0.9 }));
    const hp = this.own(new BiquadFilterNode(this.ctx, { type: 'highpass', frequency: 7000, Q: 0.5 }));
    this.oscs = METAL.map(m => this.own(new OscillatorNode(this.ctx, { type: 'square', frequency: m * this.params.tune })));
    this.oscs.forEach(o => o.connect(this.metal));
    const n = this.own(this.noise());
    n.connect(this.hiss);
    this.metal.connect(bp);
    this.hiss.connect(bp);
    bp.connect(hp).connect(this.env).connect(this.out);
    this.mix();
  }

  protected onParam(k: string) {
    if (k === 'snap') this.mix();
    if (k === 'tune') this.oscs.forEach((o, i) => this.smooth(o.frequency, METAL[i] * this.params.tune));
  }

  /** Snap sets the blend: metallic ring at the top, plain noise at the bottom. */
  private mix() {
    const s = this.params.snap;
    this.smooth(this.metal.gain, 0.55 * s);
    this.smooth(this.hiss.gain, 1.6 * (1 - s) + 0.2);
  }

  protected hit(t: number, ratio: number) {
    this.oscs.forEach((o, i) => o.frequency.setValueAtTime(METAL[i] * this.params.tune * ratio, t));
    // A new hit cuts off the last one, like a real hi-hat closing
    this.strike(this.env.gain, t, 7, this.params.decay / 4);
  }
}

// ── Panels and specs ────────────────────────────────────────────────────

function DrumPanel() {
  const audio = useAudio<DrumAudio>();
  return <>
    <Knobs cols={1}><K p="tune" /></Knobs>
    <Knobs cols={2}><K p="decay" size="sm" /><K p="snap" size="sm" /></Knobs>
    <Grow />
    <div className="drumhit"><Led get={() => audio()?.flash() ?? 0} color="#ffd23f" /></div>
    <PortRow><Ins cols={2}><J p="trig" /><J p="tune" /></Ins></PortRow>
    <PortRow><Outs cols={1}><J p="out" out /></Outs></PortRow>
  </>;
}

const JACKS = {
  inputs: [port('trig', 'Trig', 'gate'), port('tune', 'Tune', 'cv')],
  outputs: [port('out', 'Out')],
};
/** Help shared by the three drums. */
const SHARED_DOCS = {
  usage: [
    'Patch a TRIGS row into Trig for an easy drum pattern (or a SEQ-3x8 step gate, a CLOCK output or a EUCLID output), and Out into a MIX.',
    'Use several drums with one MIX, and COMP across the mix to glue the kit together.',
  ],
  tips: [
    'A short Decay with high Snap sounds tight and punchy; a long Decay with low Snap sounds soft and boomy.',
    'Patch a slow LFO or S&H into Tune for drums that change pitch from hit to hit.',
  ],
};
const JACK_DOCS = {
  inputs: {
    trig: 'Each rise above 1 V plays a hit. Patch a sequencer step, CLOCK, EUCLID or a KEYS gate here.',
    tune: 'Shifts the tuning by one octave per volt, read at each hit: patch a sequencer row here for tuned drums.',
  },
  outputs: { out: 'The drum sound, peaking around ±5 V on a hard hit.' },
};

export const kick: ModuleSpec = {
  def: {
    type: 'kick', name: 'KICK', full: 'Kick drum', hp: 6, color: moduleColor('kick'),
    params: [
      param('tune', 'Tune', 30, 150, 50, { exp: true, fmt: hz }),
      param('decay', 'Decay', 0.05, 2, 0.45, { exp: true, fmt: sec }),
      param('snap', 'Snap', 0, 1, 0.5, { fmt: pct }),
    ],
    ...JACKS,
  },
  doc: {
    purpose: 'A synthesized kick drum.',
    about: 'An analog-style kick drum. Each trigger plays a sine wave that starts high and drops quickly to the Tune pitch, which gives the thump, while a few milliseconds of noise add the beater\'s click. One module replaces the VCO, two envelopes and VCA a kick otherwise takes.',
    params: {
      tune: 'The pitch the kick settles on, 30 to 150 Hz. Around 45–60 Hz for a deep kick, higher for a tom.',
      decay: 'How long the kick rings. Short for a tight, dry kick, long for a booming one.',
      snap: 'Attack: how high the pitch sweep starts and how loud the click is. Low is soft and round, high is punchy.',
    },
    ...JACK_DOCS,
    ...SHARED_DOCS,
  },
  audio: KickAudio,
  Panel: DrumPanel,
};

export const snare: ModuleSpec = {
  def: {
    type: 'snare', name: 'SNARE', full: 'Snare drum', hp: 6, color: moduleColor('snare'),
    params: [
      param('tune', 'Tune', 100, 400, 185, { exp: true, fmt: hz }),
      param('decay', 'Decay', 0.04, 1, 0.2, { exp: true, fmt: sec }),
      param('snap', 'Snap', 0, 1, 0.6, { fmt: pct }),
    ],
    ...JACKS,
  },
  doc: {
    purpose: 'A synthesized snare drum.',
    about: 'An analog-style snare drum: two tuned partials for the drum\'s body and high-passed noise for the rattle of the snare wires. With Snap low and Decay short it is a rimshot or a tom; with Snap high it is a bright, cracking snare or a clap.',
    params: {
      tune: 'The pitch of the drum\'s body, 100 to 400 Hz.',
      decay: 'How long the snare wires ring; the body fades sooner.',
      snap: 'How loud and bright the snare wires are against the body. Low is a tom-like knock, high is all crack.',
    },
    ...JACK_DOCS,
    ...SHARED_DOCS,
  },
  audio: SnareAudio,
  Panel: DrumPanel,
};

export const hat: ModuleSpec = {
  def: {
    type: 'hat', name: 'HAT', full: 'Hi-hat', hp: 6, color: moduleColor('hat'),
    params: [
      param('tune', 'Tune', 0.5, 2, 1, { exp: true, fmt: v => '×' + v.toFixed(2) }),
      param('decay', 'Decay', 0.02, 1.5, 0.07, { exp: true, fmt: sec }),
      param('snap', 'Snap', 0, 1, 0.5, { fmt: pct }),
    ],
    ...JACKS,
  },
  doc: {
    purpose: 'A synthesized hi-hat or cymbal.',
    about: 'An analog-style hi-hat or cymbal: six detuned square waves, as in classic drum machines, blended with noise and band-passed high. Short Decay gives a closed hat, long Decay an open hat or a cymbal. Each hit cuts the previous one short, as when a real hi-hat closes, so one HAT can play both closed and open sounds.',
    params: {
      tune: 'The pitch of the metallic partials, ×0.5 to ×2.',
      decay: 'How long it rings: about 50 ms for a closed hat, 300 ms or more for an open hat, a second for a cymbal.',
      snap: 'The blend: metallic ring at the top, plain noise at the bottom.',
    },
    ...JACK_DOCS,
    ...SHARED_DOCS,
  },
  audio: HatAudio,
  Panel: DrumPanel,
};
