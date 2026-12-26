// The recordings stretched to the song's tempo, transposed or turned round, made ahead of playing: then they play as any other sound. Each is worked out in a worker, or in
// the page where none can be started. Every engine shares them, so an export need not make again what is already heard; each keeps those it
// plays (audio/clipPlayer.ts), and here only the latest are kept besides. Observer: clips on the timeline show while theirs is being made.
import { sampleOfKey, type Fitted } from '../core/audioTime';
import { makeTake, type TakeJob } from '../core/madeTake';
import { getBuffer, onSampleSounds } from './samples';
import StretchWorker from './stretchWorker?worker&inline';
import { WorkerRunner } from './workerRunner';

/** How much sound is kept for whoever asks next, in samples: about a minute and a half of stereo. */
const KEEP = 8_000_000;

/** One being made: who still wants it, as a tempo dragged by leaves many behind that nobody will hear. */
interface Making { sample: string; wanted: (() => boolean)[]; done: Promise<AudioBuffer | null> }

/** The samples of a channel that are needed. Turned round, the recording begins at the end it is known to have, whatever the decoder put after it. */
export function soundOf(x: Float32Array, rate: number, { part, back, of }: Pick<Fitted, 'part' | 'back' | 'of'>): Float32Array {
  if (!part && !back) return x;
  const { from, to } = part ?? { from: 0, to: of }, at = Math.round((back ? of - to : from) * rate), out = new Float32Array(Math.round((to - from) * rate));
  out.set(x.subarray(Math.max(0, at), Math.max(0, at + out.length)));
  return out;
}

/** The stretched recordings, by the key of how they are stretched. */
export class FittedTakes {
  private readonly kept = new Map<string, AudioBuffer>();
  private readonly making = new Map<string, Making>();
  private readonly listeners = new Set<() => void>();
  private readonly stretcher = new WorkerRunner<TakeJob, Float32Array[]>(() => new StretchWorker(), makeTake);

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
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => soundOf(buffer.getChannelData(c), buffer.sampleRate, f));
    const out = await this.stretcher.run({ channels, rate: buffer.sampleRate, map: f.map, secs: f.secs, semis: f.semis, back: f.back, bends: f.bends }), length = out[0].length;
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
