// A track's channel strip: everything its instrument plays passes through its volume and pan on the way to
// the master limiter. Mute and solo are part of the volume (see trackLevels in core/song.ts).
import type { TrackLevel } from '../core/song';
import type { AudioHost } from './AudioModule';
import { LevelTap } from './levelTap';
import type { Drivable } from './automation';
import type { TrackStrip } from './transport';

/** How quickly volume and pan follow their controls, in seconds: fast, but without clicks. */
const SMOOTH = 0.012;

/**
 * One track's channel strip, and the host its modules run in: the engine's, except that their
 * speakers are the strip. So an AUDIO module plays into its own track without knowing about tracks.
 */
export class TrackBus implements AudioHost, TrackStrip, Drivable {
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

  /** Creates the strip on the engine's context, at its level from the start. */
  constructor(private readonly engine: AudioHost, private level: TrackLevel) {
    const { ctx } = engine;
    this.volume = new GainNode(ctx, { gain: level.gain });
    // Always two channels: a mono signal would otherwise lose 3 dB in the middle
    this.panner = new StereoPannerNode(ctx, { pan: level.pan, channelCount: 2, channelCountMode: 'explicit' });
    this.fader = new GainNode(ctx, { gain: 1 });
    this.volume.connect(this.fader).connect(this.panner).connect(engine.speakers);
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
    if (gain !== this.applied.gain) this.volume.gain.setTargetAtTime(gain, t, SMOOTH);
    if (pan !== this.applied.pan) this.panner.pan.setTargetAtTime(pan, t, SMOOTH);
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

  /** Takes the strip out of the sound. */
  destroy() {
    this.tap?.destroy();
    this.volume.disconnect();
    this.fader.disconnect();
    this.mover?.stop();
    this.mover?.disconnect();
    this.panner.disconnect();
  }

  // The host its modules see

  get ctx() { return this.engine.ctx; }
  get speakers(): AudioNode { return this.volume; }
  get silentSink() { return this.engine.silentSink; }
  get song() { return this.engine.song; }
  resume() { this.engine.resume(); }
  emitGate(moduleId: string, port: string, on: boolean, t: number, voice?: number) { this.engine.emitGate(moduleId, port, on, t, voice); }
  sourceVolts(moduleId: string, port: string, voice: number, t: number) { return this.engine.sourceVolts(moduleId, port, voice, t); }
  notePlayed(moduleId: string, pitch: number, vel: number, t: number) { this.engine.notePlayed(moduleId, pitch, vel, t); }
  stirred(moduleId: string) { this.engine.stirred(moduleId); }
  track(work: Promise<unknown>) { this.engine.track(work); }
}
