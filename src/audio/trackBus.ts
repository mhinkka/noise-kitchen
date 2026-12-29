// A track's channel strip: everything its instrument plays passes through its volume and pan on the way to
// the master limiter. Mute and solo are part of the volume (see trackLevels in core/song.ts). After the pan, it sends some of its sound to
// effect tracks; an effect track's strip gathers what is sent to it for its RETURN module (core/sends.ts). Between the volume and the pan the
// track may duck under another (core/ducking.ts), which it listens to before that one's volume.
import type { Duck } from '../core/ducking';
import type { TrackLevel } from '../core/song';
import type { AudioHost } from './AudioModule';
import { Ducker } from './ducker';
import { glide, SMOOTH } from './glide';
import { LevelTap } from './levelTap';
import type { Drivable } from './automation';
import type { TrackStrip } from './transport';

/**
 * One track's channel strip, and the host its modules run in: the engine's, except that their
 * speakers are the strip. So an AUDIO module plays into its own track without knowing about tracks.
 */
export class TrackBus implements AudioHost, TrackStrip, Drivable {
  /** All that the track plays, before its volume: what others that duck under it listen to. */
  readonly played: GainNode;
  private ducker?: Ducker;
  private readonly volume: GainNode;
  /** The volume lane of the track's clips, after the volume itself; and the pan lane, which is added to the pan. */
  private readonly fader: GainNode;
  private mover?: ConstantSourceNode;
  private readonly panner: StereoPannerNode;
  /** Made when the level is first read. */
  private tap?: LevelTap;
  /** Where lines hold the volume and pan while the song plays, over the track's own (see drive). */
  private driven: { vol?: number; pan?: number } = {};
  /** The volume and pan the strip has been set to. */
  private applied: { gain: number; pan: number };
  /** What other tracks send here, made when first asked for. */
  private gathered?: GainNode;
  /** The recordings of the track's clips, made when first asked for; and whether its instrument takes them, rather than the strip. */
  private recorded?: GainNode;
  private through = false;
  /** The level of each send, by the effect track it goes to, and where it goes. */
  /** Where the strip plays: the engine's output, or the strip of the group the track is in. */
  private out: AudioNode;
  private readonly sending = new Map<string, { gain: GainNode; to: AudioNode }>();

  /** Creates the strip on the engine's context, at its level from the start. */
  constructor(private readonly engine: AudioHost, private level: TrackLevel) {
    const { ctx } = engine;
    this.played = new GainNode(ctx, { gain: 1 });
    this.volume = new GainNode(ctx, { gain: level.gain });
    // Always two channels: a mono signal would otherwise lose 3 dB in the middle
    this.panner = new StereoPannerNode(ctx, { pan: level.pan, channelCount: 2, channelCountMode: 'explicit' });
    this.fader = new GainNode(ctx, { gain: 1 });
    this.played.connect(this.volume).connect(this.fader).connect(this.panner).connect((this.out = engine.speakers));
    this.applied = { gain: level.gain, pan: level.pan };
  }

  /** Moves the volume and pan to a new level. */
  set(level: TrackLevel) {
    this.level = level;
    this.apply();
  }

  /** Holds the volume ('vol') or pan ('pan') where a line has it, or gives it back for undefined. Mute and solo still silence it. */
  drive(param: string, value: number | undefined) {
    if (param !== 'vol' && param !== 'pan') return;
    this.driven = { ...this.driven, [param]: value };
    this.apply();
  }

  /** Sets the strip to the level, with what lines hold over it. */
  private apply() {
    const t = this.ctx.currentTime, gain = this.level.silent ? 0 : this.driven.vol ?? this.level.gain, pan = this.driven.pan ?? this.level.pan;
    if (gain !== this.applied.gain) glide(this.volume.gain, gain, t);
    if (pan !== this.applied.pan) glide(this.panner.pan, pan, t);
    this.applied = { gain, pan };
  }

  move(kind: 'vol' | 'pan', value: number, t: number, time = SMOOTH) {
    if (kind === 'pan' && !this.mover) {
      this.mover = new ConstantSourceNode(this.ctx, { offset: 0 });
      this.mover.connect(this.panner.pan);
      this.mover.start();
    }
    const p = kind === 'vol' ? this.fader.gain : this.mover!.offset;
    p.cancelScheduledValues(t); // such as going back to rest some time after the song stopped
    p.setTargetAtTime(value, t, time);
  }

  /** How loud the track is on the left and the right, as it goes into the mix; 1 is full scale. */
  levels() { return (this.tap ??= new LevelTap(this.panner, this.silentSink)).read(); }

  /**
   * Sends to effect tracks at these levels. into: what an effect track gathers, or undefined for one that has no strip. A send whose
   * level changes glides there; one to another place is wired again.
   */
  setSends(sends: readonly { to: string; gain: number }[], into: (trackId: string) => AudioNode | undefined) {
    const t = this.ctx.currentTime, want = new Map(sends.flatMap(x => { const to = into(x.to); return to ? [[x.to, { gain: x.gain, to }] as const] : []; }));
    for (const [id, s] of [...this.sending]) {
      if (want.get(id)?.to === s.to) continue;
      s.gain.disconnect();
      this.sending.delete(id);
    }
    for (const [id, w] of want) {
      const s = this.sending.get(id);
      if (s) { glide(s.gain.gain, w.gain, t); continue; }
      const gain = new GainNode(this.ctx, { gain: w.gain });
      this.panner.connect(gain).connect(w.to);
      this.sending.set(id, { gain, to: w.to });
    }
  }

  /** Ducks under another track, whose strip is `source`; undefined for either stops it. */
  setDuck(duck: Duck | undefined, source: TrackBus | undefined) {
    if (duck && source) {
      if (!this.ducker) {
        this.ducker = new Ducker(this, duck);
        this.fader.disconnect(this.panner);
        this.fader.connect(this.ducker.stage).connect(this.panner);
      }
      this.ducker.set(duck, source.played);
    } else if (this.ducker) {
      this.fader.disconnect(this.ducker.stage);
      this.ducker.destroy();
      this.ducker = undefined;
      this.fader.connect(this.panner);
    }
  }

  /** How much softer its ducking makes the track now, in dB; 0 without one. */
  ducked(): number { return this.ducker?.reduction() ?? 0; }

  /** Plays into the strip of the track's group, or into the engine's output for undefined. direct: to its volume, past its instrument. */
  setOutput(group: TrackBus | undefined, direct: boolean) {
    this.playInto(!group ? this.engine.speakers : direct ? group.speakers : group.sendReturn());
  }

  /** Plays into a place of its own, as where tracks are rendered apart. */
  playInto(to: AudioNode) {
    if (to === this.out) return;
    this.panner.disconnect(this.out);
    this.panner.connect(to);
    this.out = to;
  }

  /** Plays into another place too, for reading the track by itself while the song is mixed as ever. */
  copyInto(to: AudioNode) { this.panner.connect(to); }

  /** What other tracks send to this one, or all that those in it play if it is a group: two channels, for RETURN. */
  sendReturn(): AudioNode { return (this.gathered ??= this.gather()); }

  /** Where the recordings of the track's clips play, which INPUT listens to. */
  recordings(): AudioNode {
    if (!this.recorded) {
      this.recorded = this.gather();
      if (!this.through) this.recorded.connect(this.speakers);
    }
    return this.recorded;
  }

  /** Whether the recordings are heard through the instrument alone (see core/recordingRoute.ts), or straight in the strip. */
  setThrough(on: boolean) {
    if (on === this.through) return;
    this.through = on;
    if (on) this.recorded?.disconnect(this.speakers); else this.recorded?.connect(this.speakers);
  }

  /** A node that adds up what comes in, in two channels. */
  private gather() { return new GainNode(this.ctx, { gain: 1, channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'speakers' }); }

  /** Takes the strip out of the sound. */
  destroy() {
    for (const s of this.sending.values()) s.gain.disconnect();
    this.sending.clear();
    this.gathered?.disconnect();
    this.recorded?.disconnect();
    this.tap?.destroy();
    this.ducker?.destroy();
    this.played.disconnect();
    this.volume.disconnect();
    this.fader.disconnect();
    this.mover?.stop();
    this.mover?.disconnect();
    this.panner.disconnect();
  }

  // The host its modules see

  get ctx() { return this.engine.ctx; }
  get speakers(): AudioNode { return this.played; }
  get silentSink() { return this.engine.silentSink; }
  get song() { return this.engine.song; }
  resume() { this.engine.resume(); }
  emitGate(moduleId: string, port: string, on: boolean, t: number, voice?: number) { this.engine.emitGate(moduleId, port, on, t, voice); }
  emitSkipped(moduleId: string, port: string, t: number, voice?: number) { this.engine.emitSkipped(moduleId, port, t, voice); }
  sourceVolts(moduleId: string, port: string, voice: number, t: number) { return this.engine.sourceVolts(moduleId, port, voice, t); }
  notePlayed(moduleId: string, pitch: number, vel: number, t: number) { this.engine.notePlayed(moduleId, pitch, vel, t); }
  wheelMoved(moduleId: string, kind: 'bend' | 'mod', value: number, t: number) { this.engine.wheelMoved?.(moduleId, kind, value, t); }
  stirred(moduleId: string) { this.engine.stirred(moduleId); }
  track(work: Promise<unknown>) { this.engine.track(work); }
}
