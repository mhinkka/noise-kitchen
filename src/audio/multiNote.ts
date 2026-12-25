// One note that MULTI plays: a sample running through its envelopes, from the moment it starts until it has died away.
import { EnvelopeWalk, envelopeAfter, envelopeEnd, envelopeValue, type Envelope } from '../core/envelope';
import { zoneShift, type Zone } from '../core/multi';
import { PlayPlace, type Round } from '../core/playPlace';
import type { ZoneSound } from './zoneSounds';

/** How far ahead envelopes are scheduled, in seconds: more than the time between two ticks of the module clock, also in a page out of sight. */
const AHEAD = 1.2;
/** The rise that keeps a note from starting with a click, and the fall of one that gives way to the next, in seconds. */
const RISE = 0.001, CUT = 0.004;
/**
 * How long a note keeps the pitch it was given before it follows V/Oct, in seconds: longer than a block of audio. A source reads its detune once in a
 * block, so one that starts within a block would play its attack at the pitch of the note before.
 */
const OWN_PITCH = 0.004;

/** Moves an audio parameter along an envelope, a little ahead of time. */
class EnvelopeRide {
  private walk: EnvelopeWalk;
  /** The time up to which it is scheduled. */
  private upTo: number;
  private waits = false;
  /** When the note was let go, and where in the envelope that was. */
  private gone?: { t: number; at: number };

  /** to: what the parameter is at a value of the envelope. */
  constructor(private readonly env: Envelope, private readonly param: AudioParam, private readonly to: (v: number) => number, private readonly start: number) {
    param.setValueAtTime(to(envelopeValue(env, 0)), start);
    this.upTo = start;
    this.walk = new EnvelopeWalk(env, 0, true);
    this.extend(start);
  }

  /** Schedules on, from what is scheduled until some time after now. */
  extend(now: number) {
    while (!this.waits && this.upTo < now + AHEAD) {
      const s = this.walk.next();
      if (!s) { this.waits = true; return; }
      this.upTo += s.secs;
      this.param.linearRampToValueAtTime(this.to(s.value), this.upTo);
      if (s.jump !== undefined) this.param.setValueAtTime(this.to(s.jump), this.upTo);
    }
  }

  /** The note is let go at time t: the envelope goes on from where it is. */
  letGo(t: number) {
    const at = envelopeAfter(this.env, 0, t - this.start, true), v = this.to(envelopeValue(this.env, at));
    this.param.cancelScheduledValues(t);
    if (t > this.start) this.param.linearRampToValueAtTime(v, t); // the slope that was cancelled, up to here
    this.param.setValueAtTime(v, t);
    this.gone = { t, at };
    this.walk = new EnvelopeWalk(this.env, at, false);
    this.upTo = t;
    this.waits = false;
    this.extend(t);
  }

  /** Where in the envelope it is at time t, in seconds from its start. */
  placeAt(t: number) {
    const { env, gone, start } = this;
    return gone && t >= gone.t ? envelopeAfter(env, gone.at, t - gone.t, false) : envelopeAfter(env, 0, Math.max(0, t - start), true);
  }

  /** The time it reached its last point at a value of 0, after which nothing more is heard; undefined before that is known. */
  get silentFrom() { return this.waits && this.walk.ended && envelopeValue(this.env, envelopeEnd(this.env)) === 0 ? this.upTo : undefined; }
}

/** The loop of a sound as it is in the sample itself, in seconds. */
const roundOf = ({ source, buffer }: ZoneSound): Round | undefined => source && { from: source.from / buffer.sampleRate, to: source.to / buffer.sampleRate, both: source.kind === 'both' };

/** What a note needs of its module. transpose: semitones; skip: the share of the sample to leave out at its start; cents: what V/Oct comes to as it starts. */
export interface MultiNoteSetup { ctx: BaseAudioContext; out: AudioNode; voct: AudioNode; zone: Zone; sound: ZoneSound; vol?: Envelope; pan?: Envelope; transpose: number; skip: number; cents: number; onEnd(): void }

/** The note. It takes itself apart when it ends. */
export class MultiNote {
  readonly zone: Zone;
  private readonly src: AudioBufferSourceNode;
  /** Lets V/Oct in, once the note no longer keeps its own pitch. */
  private readonly bend: GainNode;
  private readonly fade: GainNode;
  private readonly rides: EnvelopeRide[] = [];
  private readonly vol?: EnvelopeRide;
  private readonly pan?: EnvelopeRide;
  private released = false;
  /** When it ends, and where in the sample it is. */
  private readonly place: PlayPlace;

  /** When it starts, in audio time. */
  readonly start: number;

  constructor(private readonly setup: MultiNoteSetup, at: number) {
    // On a whole frame of audio: between two, the browser interpolates the sample, which takes the top off cymbals and the like
    const start = this.start = Math.round(at * setup.ctx.sampleRate) / setup.ctx.sampleRate;
    const { ctx, zone, sound, vol, pan, voct } = setup;
    this.zone = zone;
    this.src = new AudioBufferSourceNode(ctx, { buffer: sound.buffer, playbackRate: this.rate(setup.transpose) });
    if (sound.loop) { this.src.loop = true; this.src.loopStart = sound.loop.from; this.src.loopEnd = sound.loop.to; }
    this.bend = new GainNode(ctx, { gain: 0 });
    voct.connect(this.bend).connect(this.src.detune);
    this.src.detune.setValueAtTime(setup.cents, 0);
    this.src.detune.setValueAtTime(0, start + OWN_PITCH);
    this.bend.gain.setValueAtTime(1, start + OWN_PITCH);
    const amp = new GainNode(ctx, { gain: zone.gain }), panner = new StereoPannerNode(ctx, { pan: zone.pan });
    this.fade = new GainNode(ctx, { gain: 0 });
    this.src.connect(amp).connect(this.fade).connect(panner).connect(setup.out);
    this.fade.gain.setValueAtTime(0, start);
    this.fade.gain.linearRampToValueAtTime(1, start + RISE);
    if (vol) this.rides.push(this.vol = new EnvelopeRide(vol, amp.gain, v => v * zone.gain, start));
    // The envelope moves the sound around the zone's own place, as far as there is room
    if (pan) this.rides.push(this.pan = new EnvelopeRide(pan, panner.pan, v => zone.pan + v * (1 - Math.abs(zone.pan)), start));
    // A loop's own end counts as the end of the sample, as nothing after it is ever heard
    const end = sound.source ? sound.source.to / sound.buffer.sampleRate : sound.secs, secs = Math.min(setup.skip * sound.secs, end);
    this.place = new PlayPlace(start, secs, roundOf(sound));
    this.src.start(start, secs);
    this.src.onended = () => {
      try { voct.disconnect(this.bend); } catch { /* the module is gone */ }
      panner.disconnect();
      setup.onEnd();
    };
  }

  private rate(transpose: number) { return 2 ** ((zoneShift(this.zone) + transpose) / 12); }

  /** Follows the Pitch knob. */
  transpose(semitones: number) { this.src.playbackRate.setTargetAtTime(this.rate(semitones), this.setup.ctx.currentTime, 0.012); }

  /** Goes round another part of the same buffer, while the loop is being moved. Returns whether it could. */
  moveLoop(sound: ZoneSound) {
    if (sound.buffer !== this.setup.sound.buffer || !sound.loop || !this.src.loop) return false;
    this.place.moveLoop(roundOf(sound)!);
    this.src.loopStart = sound.loop.from;
    this.src.loopEnd = sound.loop.to;
    this.setup.sound = sound;
    return true;
  }

  /** The key is let go at time t. fade: how long it takes to die away, in seconds; undefined leaves that to the volume envelope. */
  letGo(t: number, fade: number | undefined) {
    if (this.released || t >= this.place.stops) return;
    this.released = true;
    const at = Math.max(t, this.start);
    for (const r of this.rides) r.letGo(at);
    if (fade !== undefined) this.fall(Math.max(at, this.start + RISE), fade);
  }

  /** Ends at once, as the next note starts. */
  cut(t: number) { if (t < this.place.stops) this.fall(t, CUT); }

  private fall(t: number, secs: number) {
    const g = this.fade.gain;
    if (this.place.stops === Infinity) {
      g.cancelScheduledValues(t);
      // Cut off while it still rises, it falls from where it is
      const v = Math.min(1, Math.max(0, (t - this.start) / RISE));
      if (t > this.start) g.linearRampToValueAtTime(v, t);
      g.setValueAtTime(v, t);
      g.linearRampToValueAtTime(0, t + secs);
    } else { g.cancelScheduledValues(t); g.setTargetAtTime(0, t, secs / 3); } // falling already, only faster now
    this.stopAt(t + secs + (this.place.stops === Infinity ? 0.005 : secs));
  }

  private stopAt(t: number) {
    if (t >= this.place.stops) return;
    this.place.stops = t;
    this.src.stop(t);
  }

  /** To be called at every tick of the module clock. */
  tick(now: number) {
    for (const r of this.rides) r.extend(now);
    const silent = this.vol?.silentFrom;
    if (silent !== undefined) this.stopAt(silent + 0.005);
  }

  /** Whether it is heard now. */
  get sounding() { return this.place.heard(this.setup.ctx.currentTime); }

  /** Where in its volume or pan envelope it is now, in seconds from its start; undefined where it started without one. */
  envelopePlace(which: 'vol' | 'pan') { return this[which]?.placeAt(this.setup.ctx.currentTime); }

  /** Where in the sample it is now, as a share of its length, or null while it goes round its loop too fast to be followed. volts: its pitch now. */
  position(volts: number): number | null {
    const { ctx, sound } = this.setup, at = this.place.at(ctx.currentTime, 2 ** volts * this.src.playbackRate.value);
    return at === null ? null : Math.min(1, at / sound.secs);
  }
}
