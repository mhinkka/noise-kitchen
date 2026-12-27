// How the notes of a module are bent and made to vibrate: by the wheels of a MIDI keyboard, and by the lanes of the track's clips.
// What it does is added to the pitch where the voltages start, so every instrument follows without a cable.
import type { NoteSource } from './noteReceiver';
import { PlannedVolts } from './plannedVolts';

/** How fast the vibrato of the modulation wheel is, in hertz. */
const VIBRATO_RATE = 5.5;
/** How quickly the voltages follow, in seconds: fast, but without steps to hear. */
const FOLLOW = 0.004;
/** The usual range of a pitch wheel, in semitones. A track's bend of so much is full scale on the Bend jack. */
const USUAL_RANGE = 2;
/** Where the voltages of the jacks Mod and Bend are kept among those planned. */
const MOD = 0, BEND = 1;

/** What the module lends for it. */
export interface ExpressionHost {
  readonly ctx: BaseAudioContext;
  /** Keeps a node until the module goes, starting it if it is a source. */
  own<T extends AudioNode>(node: T): T;
  /** The voltages of the module's voices, in volts per octave. */
  pitches(): readonly AudioParam[];
}

/** One module's pitch bend and modulation. The nodes that move the pitch are made when they are first needed, as most notes are never bent. */
export class Expression {
  /** The voltages behind the jacks Bend (−5 to +5 V) and Mod (0 to 10 V). */
  readonly bendJack: ConstantSourceNode;
  readonly modJack: ConstantSourceNode;
  private pitch?: ConstantSourceNode;
  private vibrato?: GainNode;
  /** The pitch wheel of a keyboard, and what the track's lane asks for, which add up. */
  private wheel = 0;
  private bend = 0;
  /** The modulation of each source, where the most counts. */
  private readonly mod = new Map<NoteSource, number>();
  private range = USUAL_RANGE;
  private readonly planned = new PlannedVolts();
  private cents = 0;

  constructor(private readonly host: ExpressionHost) {
    this.bendJack = host.own(new ConstantSourceNode(host.ctx, { offset: 0 }));
    this.modJack = host.own(new ConstantSourceNode(host.ctx, { offset: 0 }));
  }

  /** What the jack Mod is told to be at audio time t. */
  modAt(t: number) { return this.planned.at(MOD, t) ?? 0; }
  /** What the jack Bend is told to be at audio time t. */
  bendAt(t: number) { return this.planned.at(BEND, t) ?? 0; }
  /** How far the pitch wheel bends now, in semitones. */
  get wheelBend() { return this.wheel * this.range; }
  /** Follows the pitch wheel, from −1 to 1. */
  turnWheel(position: number, t: number) { this.wheel = position; this.applyBend(t); }
  /** Bends by some semitones, for a lane. atOnce: a note starts there, which a glide of any length would be heard to slide into. */
  bendBy(semitones: number, t: number, atOnce = false) { this.bend = semitones; this.applyBend(t, atOnce); }
  /** Follows a modulation wheel, or a lane, from 0 to 1. */
  modulate(amount: number, t: number, source: NoteSource) { this.mod.set(source, amount); this.applyMod(t); }
  /** How far the pitch wheel bends, in semitones. */
  setRange(semitones: number) { this.range = semitones; if (this.wheel) this.applyBend(this.host.ctx.currentTime); }
  /** How deep the vibrato is with the modulation wheel all the way up, in cents. */
  setVibrato(cents: number) { this.cents = cents; if (this.mod.size) this.applyMod(this.host.ctx.currentTime); }

  private applyBend(t: number, atOnce = false) {
    const volts = (this.wheel * this.range + this.bend) / 12;
    const jack = Math.max(-5, Math.min(5, (this.wheel + this.bend / USUAL_RANGE) * 5));
    this.follow(this.bendJack.offset, jack, t, atOnce);
    this.planned.set(BEND, t, jack);
    if (volts && !this.pitch) this.pitch = this.toPitches(new ConstantSourceNode(this.host.ctx, { offset: 0 }));
    if (this.pitch) this.follow(this.pitch.offset, volts, t, atOnce);
  }

  private applyMod(t: number) {
    const amount = Math.max(0, ...this.mod.values()), depth = amount * this.cents / 1200;
    this.follow(this.modJack.offset, amount * 10, t);
    this.planned.set(MOD, t, amount * 10);
    if (depth && !this.vibrato) {
      this.vibrato = this.toPitches(new GainNode(this.host.ctx, { gain: 0 }));
      this.host.own(new OscillatorNode(this.host.ctx, { frequency: VIBRATO_RATE })).connect(this.vibrato);
    }
    if (this.vibrato) this.follow(this.vibrato.gain, depth, t);
  }

  private follow(p: AudioParam, value: number, t: number, atOnce = false) { if (atOnce) p.setValueAtTime(value, t); else p.setTargetAtTime(value, t, FOLLOW); }

  /** Adds a node's voltage to every pitch. */
  private toPitches<T extends AudioNode>(node: T): T {
    this.host.own(node);
    for (const p of this.host.pitches()) node.connect(p);
    return node;
  }
}
