// Hearing a sample in the samples window, its properties or the Analyse window, apart from the song and past its volume. It plays through the audio output of
// the song, which the app watches and restarts when it fails; only while the app's sound is paused, through one of its own. See decision 95.
import { createContext, useContext, useEffect, useState } from 'react';
import { getBuffer } from '../../audio/samples';

/** Gives the audio output of the song as it is now, or null while the app's sound is paused. */
export type LiveOutput = () => AudioContext | null;
/** The one of the app, for the dialogs that play samples. */
export const LiveOutputContext = createContext<LiveOutput>(() => null);

/** Plays one sample at a time. live: the song's output. */
export class SamplePreview {
  /** Its own output, made when first needed. */
  private own?: AudioContext;
  /** What plays now, with the output it plays through. */
  private ctx?: AudioContext;
  private source?: AudioBufferSourceNode;
  /** When what plays was started, and how long it is, in seconds. */
  private from = 0;
  private secs = 0;
  /** Counts what was asked for, so that one decoded after another was asked for stays silent. */
  private asked = 0;

  constructor(private readonly live: LiveOutput) {}

  /** Plays a sample, by its id or as its sound, in place of any playing. onEnd: called when it has ended by itself, or could not be played; start: from where, in seconds. Call it from a click. */
  async play(sample: string | (() => AudioBuffer), onEnd: () => void, start = 0) {
    this.stop();
    const { asked } = this, ctx = this.live() ?? (this.own ??= new AudioContext());
    void ctx.resume().catch(() => {});
    const buffer = typeof sample === 'string' ? await getBuffer(ctx, sample) : sample();
    if (asked !== this.asked) return;
    if (!buffer) { onEnd(); return; }
    const source = new AudioBufferSourceNode(ctx, { buffer });
    source.connect(ctx.destination);
    const over = () => { if (this.source === source) { this.source = undefined; onEnd(); } };
    // An output that is restarted takes what plays with it, and says so in no other way
    const changed = () => { if (ctx.state === 'closed') over(); };
    ctx.addEventListener('statechange', changed);
    source.onended = () => { ctx.removeEventListener('statechange', changed); over(); };
    this.ctx = ctx;
    this.source = source;
    this.from = ctx.currentTime - start;
    this.secs = buffer.duration;
    source.start(0, start);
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

  /** Stops, and lets go of its own output. */
  close() {
    this.stop();
    void this.own?.close().catch(() => {});
    this.own = this.ctx = undefined;
  }
}

/** Hearing samples in a dialog. playing: the id of the one that plays; toggle: plays one, or stops it; place: where in it that is, as a share. */
export interface SampleListening { playing: string | null; /** sound: played in place of the sample itself; from: where it starts, in seconds. */ toggle(id: string, sound?: () => AudioBuffer, from?: number): void; stop(): void; place(): number | null }

/** Plays samples for a dialog, one at a time, until it is closed. */
export function useSampleListening(): SampleListening {
  const live = useContext(LiveOutputContext), [preview] = useState(() => new SamplePreview(live)), [playing, setPlaying] = useState<string | null>(null);
  useEffect(() => () => preview.close(), [preview]);
  const stop = () => { preview.stop(); setPlaying(null); };
  return {
    playing, stop, place: () => preview.place(),
    toggle: (id, sound, from) => {
      if (playing === id) { stop(); return; }
      setPlaying(id);
      void preview.play(sound ?? id, () => setPlaying(null), from);
    },
  };
}

/** Hearing one sound that is at hand, from anywhere in it. place: where in it it is now, as a share; toggle: plays it from its start, or stops it. */
export interface SoundListening { playing: boolean; play(from: number): void; toggle(): void; place(): number | null }

/** Plays a sound for a view, until the view is gone or shows another. */
export function useSoundListening(sound: AudioBuffer): SoundListening {
  const live = useContext(LiveOutputContext), [preview] = useState(() => new SamplePreview(live)), [playing, setPlaying] = useState<AudioBuffer | null>(null);
  useEffect(() => () => preview.close(), [preview, sound]);
  const play = (from: number) => {
    setPlaying(sound);
    void preview.play(() => sound, () => setPlaying(null), Math.min(from, sound.duration));
  };
  return { playing: playing === sound, play, place: () => preview.place(), toggle: () => { if (playing === sound) { preview.stop(); setPlaying(null); } else play(0); } };
}
