// SCOPE: two-channel oscilloscope.
import { type AudioHost, AudioModule } from '../audio/AudioModule';
import { pictureStart } from '../audio/scopeTrigger';
import { param, port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { moduleColor } from '../core/moduleGroups';

/** The jacks of the two traces. */
export const CHANNELS = ['ch1', 'ch2'];
/** The through outputs, one per channel. */
const THRU = ['out1', 'out2'];
/** Longest Time setting, in milliseconds. */
const MAX_MS = 1000;
/** Samples an analyser holds: the Web Audio maximum, about 0.7 s. */
const ANALYSER_SIZE = 32768;
/** Recorded history beyond the longest window, as a share of it, so the trigger has room to search. */
const TRIGGER_ROOM = 0.25;

/**
 * Oscilloscope audio. Each channel feeds an analyser; short windows are read from it directly, and
 * every frame also appends the newest samples to a longer ring buffer for windows the analyser
 * cannot hold. Public so its panel can read the traces.
 */
export class ScopeAudio extends AudioModule {
  private readonly analysers: AnalyserNode[];
  private readonly latest = new Float32Array(ANALYSER_SIZE);
  private readonly direct: Float32Array[];
  private readonly rings: Float32Array[];
  private readonly outs: Float32Array[];
  private write = 0; // next write position in the rings
  private lastTime = -1; // audio time of the last capture

  /** Creates both inputs, their analysers and history buffers. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    const ringLen = Math.ceil(this.ctx.sampleRate * (MAX_MS / 1000) * (1 + TRIGGER_ROOM));
    // Each input feeds its analyser and is passed on unchanged to the matching output
    this.analysers = CHANNELS.map((ch, i) => this.analyser(this.output(THRU[i], this.input(ch)), ANALYSER_SIZE));
    this.rings = CHANNELS.map(() => new Float32Array(ringLen));
    this.outs = CHANNELS.map(() => new Float32Array(ringLen));
    this.direct = CHANNELS.map(() => new Float32Array(ANALYSER_SIZE));
  }

  /**
   * The latest `length` samples of each patched channel (null if unpatched), aligned so that a steady
   * tone on channel 1 stands still on screen. Call it once per frame.
   */
  traces(length: number): (Float32Array | null)[] {
    this.capture();
    let bufs: Float32Array[];
    if (length * (1 + TRIGGER_ROOM) <= ANALYSER_SIZE) {
      // Short window: the analysers hold it, sample-exact
      this.analysers.forEach((an, i) => an.getFloatTimeDomainData(this.direct[i]));
      bufs = this.direct;
    } else {
      // Long window: the newest samples of each ring, oldest first
      const w = this.write;
      this.rings.forEach((r, i) => { this.outs[i].set(r.subarray(w)); this.outs[i].set(r.subarray(0, w), r.length - w); });
      bufs = this.outs;
    }
    const size = bufs[0].length, N = Math.min(length, Math.floor(size / (1 + TRIGGER_ROOM)));
    return this.align(bufs, N);
  }

  /** Windows of N samples ending near the newest sample, starting where the picture of channel 1 stands still or rolls (audio/scopeTrigger.ts). */
  private align(bufs: Float32Array[], N: number) {
    const start = pictureStart(bufs[0], N, this.ctx.sampleRate);
    return bufs.map((b, i) => (this.isPatched(CHANNELS[i]) ? b.subarray(start, start + N) : null));
  }

  /** Appends the samples rendered since the last call to each ring buffer. */
  private capture() {
    const now = this.ctx.currentTime;
    const fresh = this.lastTime < 0 ? ANALYSER_SIZE : Math.round((now - this.lastTime) * this.ctx.sampleRate);
    this.lastTime = now;
    const n = Math.min(fresh, ANALYSER_SIZE);
    if (n <= 0) return;
    const ringLen = this.rings[0].length;
    this.analysers.forEach((an, ch) => {
      an.getFloatTimeDomainData(this.latest);
      const src = this.latest.subarray(ANALYSER_SIZE - n), ring = this.rings[ch];
      const first = Math.min(n, ringLen - this.write);
      ring.set(src.subarray(0, first), this.write);
      ring.set(src.subarray(first), 0);
    });
    this.write = (this.write + n) % ringLen;
  }
}

const scope: ModuleSpec = {
  def: {
    type: 'scope', name: 'SCOPE', full: 'Oscilloscope', hp: 14, color: moduleColor('scope'),
    params: [
      param('time', 'Time', 2, MAX_MS, 20, { exp: true, fmt: v => (v >= 999.5 ? '1 s' : v.toFixed(v < 10 ? 1 : 0) + ' ms') }),
      param('scale', 'Scale', 1, 20, 10, { exp: true, fmt: v => '±' + v.toFixed(1) + ' V' }),
    ],
    inputs: [port('ch1', 'Ch 1'), port('ch2', 'Ch 2')],
    outputs: [port('out1', 'Out 1'), port('out2', 'Out 2')],
  },
  doc: {
    purpose: 'Shows signals as waves, so you can see what a cable carries.',
    about: 'An oscilloscope. It draws the waveform of up to two signals so you can see what you hear: the shape of an oscillator, the sweep of an envelope or the effect of a filter.',
    params: {
      time: 'How much time the screen shows, from 2 ms to 1 s. Short settings show waveforms; long ones show envelopes, LFOs and whole notes.',
      scale: 'Vertical range: the voltage at the top and bottom edges of the screen.',
    },
    inputs: {
      ch1: 'Channel 1, drawn in the colour of its cable. The display triggers on it, so a steady tone stands still. With a long Time, slow signals roll by instead, the newest at the right.',
      ch2: 'Channel 2, drawn in the colour of its cable.',
    },
    outputs: {
      out1: 'Channel 1 passed through unchanged, so the scope can sit in the middle of a patch.',
      out2: 'Channel 2 passed through unchanged.',
    },
    usage: [
      'Patch any output into Ch 1, for example VCA Out, and play a note.',
      'Patch ADSR Env into Ch 2 and set Time to its longest to watch the envelope.',
    ],
    tips: [
      'Watching only: the scope never changes the sound, so it can tap any output.',
      'To watch a signal on its way somewhere, patch it into Ch 1 and continue from Out 1, instead of adding a second cable at the source.',
    ],
  },
  audio: ScopeAudio,
};

export default scope;
