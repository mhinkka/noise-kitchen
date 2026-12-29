// Listens to the microphone while the song stands still and the metronome clicks alone, until someone begins to play or sing. What was
// heard is kept for a while, so that the recording that starts then has the beginning too. The rules are in core/soundStart.ts.
import { clickHeard, joinSong, SoundStart, type Joined } from '../core/soundStart';
import type { Metronome } from './metronome';
import type { Chunk, MicTap } from './micTap';
import type { TakeRecorder } from './takeRecorder';
import type { Transport } from './transport';

/** Frames in each level that is looked at: about 10 ms, an eighth of a chunk. */
const STEP = 512;
/** How long what was heard is kept, in seconds: a slow bar and its beginning. */
const KEPT = 8;

/** How loud some sound is (RMS), without what a microphone is off its middle by. */
function levelOf(x: Float32Array): number {
  let sum = 0, squares = 0;
  for (const v of x) { sum += v; squares += v * v; }
  return Math.sqrt(Math.max(0, squares / x.length - (sum / x.length) ** 2));
}

/** What a recording that starts by itself goes on with: where it is in the song, and what was heard until now. */
export interface HeardStart extends Joined { heard: { tap: MicTap; chunks: readonly Chunk[] } }

/** Waits for someone to begin. */
export class SoundListener {
  constructor(private readonly takes: Pick<TakeRecorder, 'tap'>, private readonly metronome: Pick<Metronome, 'placeAt'>, private readonly transport: Transport) {}

  /** Calls then once someone begins, with the microphone opened before (see TakeRecorder.open). Returns a function that stops listening, or undefined if there is no microphone. */
  listen(then: (s: HeardStart) => void): (() => void) | undefined {
    const from = this.takes.tap();
    if (!from) return undefined;
    const { tap, delay } = from, sound = new SoundStart(), { sampleRate: rate } = tap.ctx;
    let chunks: Chunk[] = [], on = true;
    tap.listen(chunk => {
      chunks = [...chunks.filter(c => c.t > chunk.t - KEPT), chunk];
      for (let i = 0; on && i + STEP / 2 <= chunk.data.length; i += STEP) {
        const t = chunk.t - delay + i / rate, place = this.metronome.placeAt(t);
        if (!place || place.beat < 0) continue;
        const began = sound.add(t, levelOf(chunk.data.subarray(i, i + STEP)), clickHeard(t, place)), at = began === undefined ? undefined : this.metronome.placeAt(began);
        if (began === undefined || !at) continue;
        on = false; // the recording has the microphone from here on
        const { transport } = this;
        then({ ...joinSong({ ...transport.tempo, ...transport.bars }, transport.position(), began, at), heard: { tap, chunks } });
      }
    });
    return () => { if (on) { on = false; tap.close(); } };
  }
}
