// One take from the microphone, from its start until its sound is a WAV file. The sound comes in chunks (micTap.ts), each with the
// time of its first frame on the audio clock, which places the take in the song to the frame. A take keeps all it needs to itself, so that one
// can come in to its end while the next has begun (see TakeRecorder).
import { secondsBetween, tempoAt } from '../core/songTime';
import type { BeatRange } from '../core/passage';
import { LivePeaks } from '../core/livePeaks';
import { beatInTake } from '../core/recordedTake';
import { encodeBuffer } from './Recorder';
import { MAX_BYTES } from './samples';
import { MicTap, type Chunk } from './micTap';
import type { Transport } from './transport';

/** The most frames a take holds: what fits in a stored recording as 16-bit mono WAV. */
const maxFrames = (rate: number) => Math.floor((MAX_BYTES - 44) / 2 / rate) * rate;
/** How far the song may be from where a take expects it, in beats, for the take to have gone round one loop all the while. */
const ASTRAY = 0.1;

/** A take that is complete: its sound, and where it goes. */
export interface FinishedTake {
  trackId: string;
  /** The sound, as a WAV file of one channel. */
  wav: ArrayBuffer;
  secs: number;
  /** The beat of the song its first frame belongs to. */
  beat: number;
  /** The beat it may last up to: the end of a passage or of the loop, if one holds it. */
  until?: number;
  /** The loop the song went round all the while, if it did: not if it was moved, or the loop or the tempo changed. */
  loop?: BeatRange;
  /** Whether it was cut short, being as long as a recording may be. */
  full: boolean;
}

/** A take while it is recorded. */
export interface TakeSoFar { beat: number; loop?: BeatRange; peaks: LivePeaks }

/** What was heard before a take was asked for, which it goes on with. after: the time from which it is in the take; from: the beat from which it is, which may lie before the one the song starts on. */
export interface HeardBefore { tap: MicTap; chunks: readonly Chunk[]; after?: number; from?: number }

/** What a take is made of. bounds: the beats to record, if not all; delay: how late the sound comes in, in seconds. */
export interface TakeParts {
  ctx: AudioContext; stream: MediaStream; trackId: string; bounds?: BeatRange; delay: number; transport: Transport;
  heard?: HeardBefore;
  /** The time the take starts at, where the song was moved to another place while it was recorded. */
  after?: number;
  /** Called when the take is as long as one can be, with what comes after it. */
  goesOn?(rest: HeardBefore): void;
  /** Called once no more sound comes in, when the microphone can be let go of. */
  released(): void;
  /** Called with the take once it is complete, unless nothing was recorded. */
  finished(t: FinishedTake): void;
}

/** A take being recorded. It records from the moment it is made. */
export class MicTake {
  private readonly tap: MicTap;
  /** What came in before it was known when the song starts, for a take that begins before that. */
  private waiting: Chunk[];
  private readonly rate: number;
  private chunks: Float32Array[] = [];
  private readonly peaks: LivePeaks;
  private frames = 0;
  /** The beat of the song its first frame belongs to; undefined until the song has started. */
  private beat?: number;
  private until?: number;
  private full = false;
  /** The loop on when it began, until the song is found somewhere else than that loop leads. */
  private loop?: BeatRange;
  /** Whether it is coming to its end, whether the song it belongs to has stopped, and whether all of it is in. */
  private ending = false;
  private songOver = false;
  private done = false;

  constructor(private readonly parts: TakeParts) {
    const { ctx, stream, heard } = parts;
    this.rate = ctx.sampleRate;
    this.peaks = new LivePeaks(this.rate);
    this.waiting = [...heard?.chunks ?? []];
    this.tap = heard?.tap ?? new MicTap(ctx, stream);
    this.tap.listen(c => this.take(c), () => this.finish());
  }

  /** What it has so far, for drawing it: where it begins, the loop it goes round, and its loudness; undefined until the song has started. */
  get soFar(): TakeSoFar | undefined { const { beat, loop, peaks } = this; return beat === undefined ? undefined : { beat, loop, peaks }; }

  /** The microphone it records. */
  get stream() { return this.parts.stream; }

  /** The song has stopped: a take that has no place in it yet gets none, as the next song played is another. */
  songStopped() { this.songOver = true; }

  /** Ends the take some seconds from now, for what was played up to now to come in. */
  end(after: number) {
    if (this.ending) return;
    this.close();
    if (after > 0) setTimeout(() => this.collect(), after * 1000); else this.collect();
  }

  /** Notes where it ends. */
  private close() {
    this.ending = true;
    // Read now, as another passage or loop may play by the time all of it is in
    const { loop } = this.parts.transport, to = this.parts.bounds?.to ?? Infinity, { beat } = this;
    const until = Math.min(to, loop && (beat === undefined || beat < loop.end) ? loop.end : Infinity);
    if (until < Infinity) this.until = until;
  }

  /** Asks for the last of the sound, and waits for it. */
  private collect() {
    if (this.done) return;
    this.tap.end();
  }

  /** Lets go of the microphone and hands the take on, if anything was recorded. */
  private finish(keepTap = false) {
    if (this.done) return;
    this.done = true;
    if (!keepTap) this.tap.close();
    this.parts.released();
    const { beat, frames, rate, until, loop, full, parts: { trackId, finished } } = this;
    if (beat === undefined || !frames) return;
    const buf = new AudioBuffer({ length: frames, sampleRate: rate, numberOfChannels: 1 });
    let at = 0;
    for (const c of this.chunks) { buf.copyToChannel(c, 0, at); at += c.length; }
    this.chunks = [];
    void encodeBuffer(buf, { format: 'wav16', mono: true, kbps: 0, waitForSound: false, prefix: '' }).arrayBuffer().then(wav =>
      finished({ trackId, wav, secs: frames / rate, beat, ...(until !== undefined && until > beat ? { until } : {}), ...(loop ? { loop } : {}), full }));
  }

  /** Whether the song was elsewhere at an audio time than this take has it, going round its loop. */
  private strays(heard: number): boolean {
    const { beat, loop } = this, { transport } = this.parts, now = transport.beatOf(heard);
    if (now > loop!.to + ASTRAY) return true; // past the end of the loop, as when it was made longer
    const off = Math.abs(now - beatInTake(transport.tempo, beat!, loop, this.frames / this.rate));
    // At the seam, one may be at the end of the loop and the other at its start already
    return Math.min(off, Math.abs(off - (loop!.to - loop!.from))) > ASTRAY;
  }

  /** Takes a chunk: what came before the song started, in the count-in, is left out; the first frame after it fixes where the take is. */
  private take(chunk: Chunk) {
    if (this.full) return;
    // The song it began before is not placed yet
    if (this.parts.heard && this.parts.transport.startsAt === undefined && !this.songOver) { this.waiting.push(chunk); return; }
    const all = [...this.waiting, chunk];
    this.waiting = [];
    for (const c of all) this.add(c);
  }

  private add({ t, data }: Chunk) {
    if (this.full || this.done) return;
    const all = data.length;
    const { rate } = this, { transport, bounds, delay, heard: before, after = before?.after } = this.parts;
    if (this.beat === undefined) {
      const { startsAt } = transport, heard = t - delay;
      if (this.songOver || startsAt === undefined) return;
      const earliest = after ?? (before ? -Infinity : startsAt);
      if (heard + data.length / rate <= earliest) return;
      const skip = Math.max(0, Math.ceil((earliest - heard) * rate - 1e-6)); // a hair over a frame is rounding, not a frame
      data = data.subarray(skip);
      // The transport knows the beat only of the last moment, so the place is fixed as the first chunk comes in
      const first = heard + skip / rate;
      let beat = first < startsAt ? transport.beatOf(startsAt) - (startsAt - first) * tempoAt(transport.tempo, transport.beatOf(startsAt)) / 60 : transport.beatOf(first);
      const from = bounds?.from ?? before?.from;
      if (from !== undefined && beat < from) {
        // A passage counts in before its start, and a stretch of the song has some bars before it: the take starts where they end
        const cut = Math.round(secondsBetween(transport.tempo, beat, from) * rate);
        if (cut >= data.length) return;
        data = data.subarray(cut);
        beat = from;
      }
      this.beat = beat;
      const { loop } = transport;
      if (loop && beat < loop.end) this.loop = { from: loop.start, to: loop.end };
    } else if (this.loop && !this.ending && transport.playing && this.strays(t - delay)) this.loop = undefined;
    const room = maxFrames(rate) - this.frames;
    let rest: Chunk | undefined;
    if (data.length > room) {
      rest = { t: t + (all - data.length + room) / rate, data: data.slice(room) };
      data = data.subarray(0, room);
      this.full = true;
    }
    if (data.length) { this.chunks.push(data.slice()); this.frames += data.length; this.peaks.add(data); }
    if (!rest) return;
    const { goesOn } = this.parts;
    if (!goesOn || this.ending) { this.end(0); this.finish(); return; }
    this.full = false; // it is not cut short: the next take has the rest, and the microphone
    this.close();
    this.finish(true);
    goesOn({ tap: this.tap, chunks: [rest], after: rest.t - delay });
  }
}
