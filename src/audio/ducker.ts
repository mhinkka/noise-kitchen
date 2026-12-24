// The gain that makes a track duck under another (core/ducking.ts), as part of its channel strip. It is a processor like those of modules, so it
// loads, and is waited for before a render, as they are.
import type { Duck } from '../core/ducking';
import type { AudioHost } from './AudioModule';
import { DspModule } from './DspModule';
import { DuckDsp } from './duckDsp';
import { LevelTap } from './levelTap';

const settings = ({ depth, release, low }: Duck) => ({ depth, release, low: low ? 1 : 0 });

/** Makes what passes through `stage` softer while another track sounds. */
export class Ducker extends DspModule {
  /** The sound of the track that ducks goes through this. */
  readonly stage: GainNode;
  private heard?: AudioNode;
  /** Made when the ducking is first read. */
  private tap?: LevelTap;

  constructor(host: AudioHost, duck: Duck) {
    super(host, 'duck', settings(duck), DuckDsp, 'ducker', 1, ['depth', 'release', 'low'], 1);
    this.stage = this.own(new GainNode(this.ctx, { gain: 1 }));
    // Added to the 1 it has, so that a processor not there yet, or at rest, leaves the sound as it is
    this.dspOut.connect(this.stage.gain, 0);
  }

  /** Ducks in this way under what this node plays. */
  set(duck: Duck, source: AudioNode) {
    for (const [k, v] of Object.entries(settings(duck))) if (this.params[k] !== v) { this.params[k] = v; this.onParam(k, v); }
    if (source === this.heard) return;
    this.unhear();
    source.connect(this.dspIn, 0, 0);
    this.heard = source;
  }

  /** How much softer it makes the track now, in dB: the most of the last moment. */
  reduction(): number {
    // What the processor sends out is its gain less 1, so the peak of that is how far the gain has gone down
    const [down] = (this.tap ??= new LevelTap(this.dspOut, this.host.silentSink)).read();
    return down > 0 ? -20 * Math.log10(Math.max(1e-3, 1 - down)) : 0;
  }

  private unhear() {
    try { this.heard?.disconnect(this.dspIn); } catch { /* the track is gone, and with it its connections */ }
    this.heard = undefined;
  }

  destroy() { this.unhear(); this.tap?.destroy(); super.destroy(); }
}
