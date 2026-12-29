// Records the microphone into a sample for SAMPLER: mono, up to MAX_TAKE seconds, then tidied up
// (silence trimmed at both ends, level evened out) and turned into a WAV file the sample store keeps.
import { hasMicrophone, NO_MIC } from './micAccess';
import { micErrorText, openMicrophone } from './microphone';
import { encodeBuffer } from './Recorder';

/** Longest take, in seconds. */
export const MAX_TAKE = 30;
/** Frames per processing block. */
const BLOCK = 2048;
/** Level below which a take counts as silence at its ends: about −50 dB. */
const QUIET = 0.003;
/** Silence kept before the first sound and after the last, and the fades there, in seconds. */
const MARGIN = 0.01;
/** Peak level a take is brought to. */
const PEAK = 0.9;

/**
 * A take tidied up for playing: the silence before the first sound and after the last cut away (a
 * MARGIN left, faded), and the level raised or lowered so the loudest point is at PEAK. Returns
 * null when the take is silent.
 */
export function prepareTake(x: Float32Array, rate: number): Float32Array | null {
  let first = -1, last = -1, peak = 0;
  for (let i = 0; i < x.length; i++) {
    const a = Math.abs(x[i]);
    if (a > peak) peak = a;
    if (a >= QUIET) { if (first < 0) first = i; last = i; }
  }
  if (first < 0) return null;
  const m = Math.round(MARGIN * rate);
  const s = Math.max(0, first - m), e = Math.min(x.length, last + 1 + m);
  const out = x.slice(s, e), g = PEAK / peak;
  for (let i = 0; i < out.length; i++) {
    const fade = Math.min(1, i / m, (out.length - 1 - i) / m);
    out[i] *= g * Math.max(0, fade);
  }
  return out;
}

/** One take from the microphone: started by open(), ended by stop() or cancel(). */
export class MicRecorder {
  private readonly chunks: Float32Array[] = [];
  private frames = 0;
  private peak = 0;
  private readonly max: number;

  private constructor(private readonly ctx: BaseAudioContext, private readonly stream: MediaStream,
    private readonly source: MediaStreamAudioSourceNode, private readonly node: ScriptProcessorNode) {
    this.max = Math.round(MAX_TAKE * ctx.sampleRate);
    node.onaudioprocess = e => {
      if (this.full()) return;
      const n = e.inputBuffer.numberOfChannels, l = e.inputBuffer.getChannelData(0), r = n > 1 ? e.inputBuffer.getChannelData(1) : l;
      const take = Math.min(l.length, this.max - this.frames), mono = new Float32Array(take);
      for (let i = 0; i < take; i++) {
        const v = (l[i] + r[i]) / 2;
        mono[i] = v;
        const a = Math.abs(v);
        if (a > this.peak) this.peak = a;
      }
      this.chunks.push(mono);
      this.frames += take;
    };
  }

  /**
   * Opens the microphone (asking for permission the first time) and starts recording on ctx. sink
   * keeps the recording running without being heard. Throws an Error saying why it could not start.
   */
  static async open(ctx: BaseAudioContext, sink: AudioNode): Promise<MicRecorder> {
    if (!(ctx instanceof AudioContext)) throw new Error('Recording needs the live audio.');
    if (!hasMicrophone()) throw new Error(NO_MIC);
    let stream: MediaStream;
    try { stream = await openMicrophone(true); } catch (e) { throw new Error(micErrorText(e)); }
    const source = new MediaStreamAudioSourceNode(ctx, { mediaStream: stream });
    const node = ctx.createScriptProcessor(BLOCK, 2, 1);
    source.connect(node);
    node.connect(sink);
    return new MicRecorder(ctx, stream, source, node);
  }

  /** Length recorded so far, in seconds. */
  seconds() { return this.frames / this.ctx.sampleRate; }

  /** Whether the take has reached MAX_TAKE and records no more. */
  full() { return this.frames >= this.max; }

  /** The loudest level since the last call (0–1), for a level light. */
  level() { const p = this.peak; this.peak = 0; return p; }

  /** Ends the take and returns it as a WAV file, tidied up (see prepareTake), or null if it was silent. */
  stop(): Blob | null {
    this.close();
    const all = new Float32Array(this.frames);
    let o = 0;
    for (const c of this.chunks) { all.set(c, o); o += c.length; }
    const take = prepareTake(all, this.ctx.sampleRate);
    if (!take) return null;
    const buf = new AudioBuffer({ length: take.length, sampleRate: this.ctx.sampleRate, numberOfChannels: 1 });
    buf.copyToChannel(take, 0);
    return encodeBuffer(buf, { format: 'wav16', kbps: 0, mono: true, waitForSound: false, prefix: '' });
  }

  /** Ends the take and throws it away. */
  cancel() { this.close(); }

  private close() {
    this.node.onaudioprocess = null;
    try { this.source.disconnect(); this.node.disconnect(); } catch { /* already gone */ }
    this.stream.getTracks().forEach(t => t.stop());
  }
}
