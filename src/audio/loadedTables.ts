// The wavetables loaded from files, ready to play. Each is a sample of this browser, read at its own rate and prepared in a worker, once for all
// WAVE modules. Also finds the waves in a recording, in the same worker.
import { oneChannel } from '../core/analysis/spectrogram';
import { readWav } from '../core/wavFile';
import { isLoaded, preparedWave, waveKey, type LoadedWave, type Wave } from '../core/wavetable';
import type { PreparedTable } from '../core/wavetableBands';
import { waveWork, type FoundFrames, type WaveJob } from '../core/wavetableFrom';
import { MAX_FRAMES, type Frame } from '../core/waveFrame';
import { loadedSample, onSampleSounds } from './samples';
import WaveWorker from './waveWorker?worker&inline';
import { WorkerRunner } from './workerRunner';
import { zoneSounds } from './zoneSounds';

/** How many are kept: the largest take 8 MB each. */
const KEEP = 10;

/** Prepares loaded tables, and keeps those used last (an Observer for the views that show them). */
class LoadedTables {
  private readonly runner = new WorkerRunner<WaveJob, PreparedTable | FoundFrames | null>(() => new WaveWorker(), waveWork);
  /** By key, the latest used last. ready: null where the sample is not in this browser, or no file that can be read. */
  private readonly kept = new Map<string, { sample: string; work: Promise<PreparedTable | null>; ready?: PreparedTable | null }>();
  /** Waves found in whole samples, for the assistant, by id. */
  private readonly found = new Map<string, readonly Frame[]>();
  private readonly listeners = new Set<() => void>();

  /** The table, prepared if it is not yet. */
  load(w: LoadedWave): Promise<PreparedTable | null> { return this.entry(w).work; }

  /** The table if it is ready, 'missing' if it cannot be had, and else undefined, while it is being prepared. */
  now(w: LoadedWave): PreparedTable | 'missing' | undefined { const { ready } = this.entry(w); return ready === null ? 'missing' : ready; }

  /** Forgets what was made of some samples, as they have come or gone. */
  forget(ids: ReadonlySet<string>) {
    for (const [k, e] of this.kept) if (ids.has(e.sample)) this.kept.delete(k);
    ids.forEach(id => this.found.delete(id));
    this.changed();
  }

  readonly subscribe = (cb: () => void) => { this.listeners.add(cb); return () => { this.listeners.delete(cb); }; };

  /** The waves in a part of a sample, from and to in seconds; null if it has no clear note, or is not there. */
  async frames(ctx: BaseAudioContext, sample: string, from: number, to: number, count: number): Promise<FoundFrames | null> {
    const plain = await zoneSounds.sample(ctx, sample);
    if (!plain) return null;
    const { buffer } = plain, x = oneChannel(Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c)));
    return await this.runner.run({ x, rate: buffer.sampleRate, from, to, count }) as FoundFrames | null;
  }

  /** Finds the waves of a whole sample, and keeps them for foundIn(). Whether there are any. */
  async find(ctx: BaseAudioContext, sample: string): Promise<boolean> {
    if (this.found.has(sample)) return true;
    const f = await this.frames(ctx, sample, 0, Infinity, MAX_FRAMES);
    if (f) this.found.set(sample, f.frames);
    return !!f;
  }
  /** What find() found. */
  foundIn(sample: string): readonly Frame[] | undefined { return this.found.get(sample); }

  private entry(w: LoadedWave) {
    const key = waveKey(w), had = this.kept.get(key), use = had ?? { sample: w.sample, work: this.prepare(key, w) } as NonNullable<typeof had>;
    if (had) this.kept.delete(key);
    this.kept.set(key, use);
    if (had) return use;
    if (this.kept.size > KEEP) this.kept.delete(this.kept.keys().next().value!);
    const done = (t: PreparedTable | null) => { use.ready = t; this.changed(); };
    use.work.then(done, () => done(null));
    return use;
  }

  private async prepare(key: string, { sample, size }: LoadedWave): Promise<PreparedTable | null> {
    const bytes = (await loadedSample(sample))?.bytes, wav = bytes && readWav(bytes);
    return wav && wav.channels[0].length >= size ? await this.runner.run({ key, samples: wav.channels[0], size }) as PreparedTable : null;
  }

  private changed() { this.listeners.forEach(cb => cb()); }
}

/** The one store of them. */
export const loadedTables = new LoadedTables();
onSampleSounds(ids => loadedTables.forget(ids));

/** Any wavetable ready to play, if it is; see LoadedTables.now for the others. */
export const tableNow = (w: Wave | undefined) => (isLoaded(w) ? loadedTables.now(w) : preparedWave(w));
