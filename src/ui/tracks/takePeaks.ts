// The loudness of recordings over time, for drawing audio clips: each recording is decoded once and reduced to the highest and lowest
// value of every short bin. Observer: a clip being drawn subscribes, and is drawn again once its recording is ready.
import { getBuffer, loadedSample, onSampleSounds } from '../../audio/samples';
import { USUAL_RATE } from '../../audio/zoneSounds';
import { BINS_PER_SECOND } from '../../core/livePeaks';
import { soundFileFacts } from '../../core/soundFile';

export { BINS_PER_SECOND };

/** A recording's loudness: for bin i, its lowest value at 2i and its highest at 2i+1, from −1 to 1. */
export interface Peaks { values: Float32Array; bins: number; secs: number; channels: number }
/** The same with how many samples to the second its file has, in which the places of loops are counted. */
export interface FilePeaks extends Peaks { fileRate: number }

/** What is known of a recording: its peaks, not yet, or that it is not in this browser. */
export type PeaksState = FilePeaks | 'loading' | 'missing';

/** Reduces audio to bins of its lowest and highest values; with two channels, of their mean. */
export function peaksOf(channels: readonly Float32Array[], rate: number): Peaks {
  const length = channels[0]?.length ?? 0, per = Math.max(1, Math.round(rate / BINS_PER_SECOND)), bins = Math.ceil(length / per);
  const values = new Float32Array(bins * 2);
  for (let b = 0; b < bins; b++) {
    let lo = 0, hi = 0;
    for (let i = b * per, end = Math.min(length, i + per); i < end; i++) {
      let v = 0;
      for (const c of channels) v += c[i];
      v /= channels.length;
      if (v < lo) lo = v; else if (v > hi) hi = v;
    }
    values[2 * b] = lo;
    values[2 * b + 1] = hi;
  }
  return { values, bins, secs: length / rate, channels: channels.length };
}

/** The peaks of every recording asked for, by sample id. */
class PeakStore {
  private readonly known = new Map<string, PeaksState>();
  private readonly listeners = new Set<() => void>();
  private ctx?: BaseAudioContext;
  /** How many times something was forgotten: what was decoded meanwhile may be of a sound that is gone. */
  private forgotten = 0;

  /** What is known of a recording now; asking starts decoding it. */
  get(id: string): PeaksState {
    const known = this.known.get(id);
    if (known) return known;
    this.known.set(id, 'loading');
    void this.decode(id);
    return 'loading';
  }

  /** Calls cb when a recording is ready or found missing. Returns a function that stops listening. */
  readonly subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => { this.listeners.delete(cb); };
  };

  /** Puts in the peaks of a recording that is being made, under an id of its own. */
  show(id: string, peaks: Peaks) {
    this.known.set(id, { ...peaks, fileRate: USUAL_RATE });
    this.listeners.forEach(cb => cb());
  }

  /** Forgets recordings whose sound came or went, to be asked for again. */
  forget(ids: ReadonlySet<string>) {
    ids.forEach(id => this.known.delete(id));
    this.forgotten++;
    this.listeners.forEach(cb => cb());
  }

  private async decode(id: string) {
    // Any context decodes: the samples are kept apart from the engine's
    this.ctx ??= new OfflineAudioContext(1, 1, 44100);
    const { forgotten } = this;
    const buffer = await getBuffer(this.ctx, id).catch(() => null);
    const bytes = (await loadedSample(id))?.bytes;
    const channels = buffer ? Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, i) => buffer.getChannelData(i)) : [];
    if (forgotten !== this.forgotten) this.known.delete(id);
    else this.known.set(id, buffer ? { ...peaksOf(channels, buffer.sampleRate), fileRate: (bytes && soundFileFacts(bytes)?.rate) || USUAL_RATE } : 'missing');
    this.listeners.forEach(cb => cb());
  }
}

/** The one store of recordings' peaks. */
export const takePeaks = new PeakStore();
onSampleSounds(ids => takePeaks.forget(ids));
