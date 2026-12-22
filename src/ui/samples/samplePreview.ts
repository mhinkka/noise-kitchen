// Hearing a sample in the samples window, apart from the song: on an audio context of its own, so that it sounds also while the app's sound is
// paused, and starts no song or instrument.
import { getBuffer } from '../../audio/samples';

/** Plays one sample at a time. */
export class SamplePreview {
  private ctx?: AudioContext;
  private source?: AudioBufferSourceNode;
  /** Counts what was asked for, so that one decoded after another was asked for stays silent. */
  private asked = 0;

  /** Plays a sample from its start, by its id or as its sound, in place of any playing. onEnd: called when it has ended by itself, or could not be played. Call it from a click. */
  async play(sample: string | (() => AudioBuffer), onEnd: () => void) {
    this.stop();
    const { asked } = this, ctx = (this.ctx ??= new AudioContext());
    void ctx.resume().catch(() => {});
    const buffer = typeof sample === 'string' ? await getBuffer(ctx, sample) : sample();
    if (asked !== this.asked) return;
    if (!buffer) { onEnd(); return; }
    const source = new AudioBufferSourceNode(ctx, { buffer });
    source.connect(ctx.destination);
    source.onended = () => { if (this.source === source) { this.source = undefined; onEnd(); } };
    this.source = source;
    source.start();
  }

  /** Stops what plays. */
  stop() {
    this.asked++;
    const { source } = this;
    this.source = undefined;
    source?.stop();
  }

  /** Stops, and lets go of the audio context. */
  close() {
    this.stop();
    void this.ctx?.close().catch(() => {});
    this.ctx = undefined;
  }
}
