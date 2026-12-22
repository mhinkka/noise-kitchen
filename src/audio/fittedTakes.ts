// The recordings stretched to the song's tempo, made ahead of playing: then they play as any other sound. Each is worked out in a worker, or in
// the page where none can be started. Every engine shares them, so an export need not make again what is already heard; each keeps those it
// plays (audio/clipPlayer.ts), and here only the latest are kept besides. Observer: clips on the timeline show while theirs is being made.
import { sampleOfKey, type Fitted } from '../core/audioTime';
import { stretch } from '../core/stretch';
import { getBuffer, onSampleSounds } from './samples';
import type { StretchDone, StretchJob } from './stretchWorker';
import StretchWorker from './stretchWorker?worker&inline';

/** How much sound is kept for whoever asks next, in samples: about a minute and a half of stereo. */
const KEEP = 8_000_000;

/** One being made: who still wants it, as a tempo dragged by leaves many behind that nobody will hear. */
interface Making { sample: string; wanted: (() => boolean)[]; done: Promise<AudioBuffer | null> }

/** Stretches channels in a worker, one job after another (Proxy); in the page if no worker can run. */
class WorkerStretcher {
  private worker?: Worker | null;
  private next = 1;
  private readonly jobs = new Map<number, { job: StretchJob; done(c: Float32Array[]): void; failed(e: unknown): void }>();

  run(channels: Float32Array[], rate: number, { map, secs }: Fitted): Promise<Float32Array[]> {
    return new Promise((done, failed) => {
      const job: StretchJob = { id: this.next++, channels, rate, map, secs };
      this.jobs.set(job.id, { job, done, failed });
      if (this.worker === undefined) this.start();
      if (this.worker) this.worker.postMessage(job); else this.runHere();
    });
  }

  private start() {
    try {
      this.worker = typeof Worker === 'undefined' ? null : new StretchWorker();
    } catch { this.worker = null; }
    if (!this.worker) return;
    this.worker.onmessage = (e: MessageEvent<StretchDone>) => { this.jobs.get(e.data.id)?.done(e.data.channels); this.jobs.delete(e.data.id); };
    // Refused by the page's policy, or broken: what waits is done here
    this.worker.onerror = () => { this.worker?.terminate(); this.worker = null; this.runHere(); };
  }

  private runHere() {
    for (const [id, { job, done, failed }] of [...this.jobs]) {
      this.jobs.delete(id);
      try { done(stretch(job.channels, job.rate, job.map, job.secs)); } catch (e) { failed(e); }
    }
  }
}

/** The stretched recordings, by the key of how they are stretched. */
export class FittedTakes {
  private readonly kept = new Map<string, AudioBuffer>();
  private readonly making = new Map<string, Making>();
  private readonly listeners = new Set<() => void>();
  private readonly stretcher = new WorkerStretcher();

  /** Calls cb when one is begun or done. Returns a function that stops listening. */
  readonly subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => { this.listeners.delete(cb); };
  };

  /** Whether a recording is being stretched, in some way. */
  busy(sample: string) { return [...this.making.values()].some(m => m.sample === sample); }

  /** Forgets what was made of some samples. */
  forget(ids: ReadonlySet<string>) { for (const key of [...this.kept.keys()]) if (ids.has(sampleOfKey(key))) this.kept.delete(key); }

  /** One made before, if it is still kept. */
  get(key: string): AudioBuffer | undefined {
    const b = this.kept.get(key);
    if (b) { this.kept.delete(key); this.kept.set(key, b); } // now the latest used
    return b;
  }

  /**
   * A recording stretched, or null if it is not in this browser or nobody wants it any more. settle: how long to wait first, in
   * milliseconds, to see whether it still is wanted. ctx: any context, for decoding.
   */
  make(ctx: BaseAudioContext, f: Fitted, wanted: () => boolean, settle = 0): Promise<AudioBuffer | null> {
    const kept = this.get(f.key), under = this.making.get(f.key);
    if (kept) return Promise.resolve(kept);
    if (under) { under.wanted.push(wanted); return under.done; }
    const m: Making = { sample: f.sample, wanted: [wanted], done: Promise.resolve(null) };
    this.making.set(f.key, m);
    m.done = this.work(ctx, f, m, settle).catch(() => null).finally(() => { this.making.delete(f.key); this.tell(); });
    this.tell();
    return m.done;
  }

  private async work(ctx: BaseAudioContext, f: Fitted, m: Making, settle: number): Promise<AudioBuffer | null> {
    if (settle) await new Promise(r => setTimeout(r, settle));
    if (!m.wanted.some(w => w())) return null;
    const buffer = await getBuffer(ctx, f.sample);
    if (!buffer) return null;
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
    const out = await this.stretcher.run(channels, buffer.sampleRate, f), length = out[0].length;
    if (!length) return null;
    const made = new AudioBuffer({ numberOfChannels: out.length, length, sampleRate: buffer.sampleRate });
    out.forEach((x, c) => made.copyToChannel(x, c));
    this.keep(f.key, made);
    return made;
  }

  /** Keeps one, and lets go of the least lately used where there are too many. */
  private keep(key: string, b: AudioBuffer) {
    this.kept.set(key, b);
    let size = 0;
    for (const [k, x] of [...this.kept].reverse()) { size += x.length * x.numberOfChannels; if (size > KEEP) this.kept.delete(k); }
  }

  private tell() { this.listeners.forEach(cb => cb()); }
}

/** The one store of them. */
export const fittedTakes = new FittedTakes();
onSampleSounds(ids => fittedTakes.forget(ids));
