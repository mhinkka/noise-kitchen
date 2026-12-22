// Hearing a sample in the samples window or in its properties, apart from the song: on an audio context of its own, so that it sounds also while the app's sound is
// paused, and starts no song or instrument.
import { useEffect, useState } from 'react';
import { getBuffer } from '../../audio/samples';

/** Plays one sample at a time. */
export class SamplePreview {
  private ctx?: AudioContext;
  private source?: AudioBufferSourceNode;
  /** When what plays was started, and how long it is, in seconds. */
  private from = 0;
  private secs = 0;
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
    this.from = ctx.currentTime;
    this.secs = buffer.duration;
    source.start();
  }

  /** Where in the sample it is now, as a share of its length; null while nothing plays. */
  place(): number | null { return this.source && this.ctx && this.secs ? Math.min(1, (this.ctx.currentTime - this.from) / this.secs) : null; }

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

/** Hearing samples in a dialog. playing: the id of the one that plays; toggle: plays one, or stops it; place: where in it that is, as a share. */
export interface SampleListening { playing: string | null; toggle(id: string): void; stop(): void; place(): number | null }

/** Plays samples for a dialog, one at a time, until it is closed. */
export function useSampleListening(): SampleListening {
  const [preview] = useState(() => new SamplePreview()), [playing, setPlaying] = useState<string | null>(null);
  useEffect(() => () => preview.close(), [preview]);
  const stop = () => { preview.stop(); setPlaying(null); };
  return {
    playing, stop, place: () => preview.place(),
    toggle: id => {
      if (playing === id) { stop(); return; }
      setPlaying(id);
      void preview.play(id, () => setPlaying(null));
    },
  };
}
