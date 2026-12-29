// Recording a voice or an instrument from the microphone onto a track, as an audio clip: opens the microphone, and starts and ends takes
// (micTake.ts). What was played along to came out of the speakers late, and the microphone's sound reaches the clock late too: both
// delays are taken off where a take lies, and a take goes on that much longer, for its last moment to come in.
import type { BeatRange } from '../core/passage';
import { openMicrophone } from './microphone';
import { MicTake, type FinishedTake, type HeardBefore, type TakeSoFar } from './micTake';
import { MicTap, registerTakes } from './micTap';
import type { Transport } from './transport';

export type { FinishedTake } from './micTake';

/** How much longer than the delay recording goes on after the song stops, in seconds, for what rings on. */
const TAIL = 0.15;
/** The most of a delay that is believed, in seconds. */
const MAX_DELAY = 0.5;

/** What the take recorder needs from the engine. */
export interface TakeHost {
  /** The audio context, if it is a live one. */
  ctx(): AudioContext | undefined;
  /** How late the speakers are, in seconds. */
  outputDelay(): number;
  /** A correction set by the person, in seconds: more moves takes earlier. */
  correction(): number;
}

/** Records takes from the microphone onto the armed track while the song plays. */
export class TakeRecorder {
  private stream?: MediaStream;
  /** The take being recorded, and how late its sound comes in. One that is ending is no longer it, so that the next can begin at once. */
  private current?: { take: MicTake; delay: number; trackId: string; bounds?: BeatRange };
  /** The last move of the song that is known of. */
  private moved?: Transport['lastJump'];
  /** Every take whose sound is still coming in. */
  private readonly live = new Set<MicTake>();
  private readonly writers = new Set<(t: FinishedTake) => void>();

  constructor(private readonly host: TakeHost, private readonly transport: Transport) {
    transport.subscribe(() => {
      if (transport.playing) { this.follow(); return; }
      this.endCurrent(TAIL);
      this.live.forEach(t => t.songStopped());
    });
  }

  /** Calls cb with each take once it is complete. Returns a function that stops listening. */
  readonly onTake = (cb: (t: FinishedTake) => void) => { this.writers.add(cb); return () => { this.writers.delete(cb); }; };

  /** Opens the microphone, which the browser may ask the person about, and gets ready to record. Throws if it cannot. */
  async open() {
    const ctx = this.host.ctx();
    if (!ctx) throw new Error('Recordings can be made only while the sound runs.');
    if (!this.stream?.active) this.stream = await openMicrophone(true);
    await registerTakes(ctx);
  }

  /** Lets go of the microphone, which the browser shows as no longer in use, once the takes that use it are in. */
  close() {
    this.stop();
    const { stream } = this;
    this.stream = undefined;
    if (stream) this.letGo(stream);
  }

  /** The sound of the microphone opened with open(), to listen to, and how late it is; undefined if none is open. */
  tap(): { tap: MicTap; delay: number } | undefined {
    const ctx = this.host.ctx(), { stream } = this;
    return ctx && stream ? { tap: new MicTap(ctx, stream), delay: this.delayOf(stream) } : undefined;
  }

  /** How long after what it was played along to a sound comes in, in seconds. */
  private delayOf(stream: MediaStream) {
    const input = stream.getAudioTracks()[0]?.getSettings() as MediaTrackSettings & { latency?: number };
    return Math.min(MAX_DELAY, Math.max(0, this.host.outputDelay()) + Math.max(0, input?.latency ?? 0)) + this.host.correction();
  }

  /** Starts a take on a track, from the microphone opened with open(). To be called before the song plays. bounds: the beats to record, if not all; heard: what was heard already, for a take that goes on with it; after: when it starts, if not with the song. */
  begin(trackId: string, bounds?: BeatRange, heard?: HeardBefore, after?: number) {
    const ctx = this.host.ctx(), { stream, transport } = this;
    if (this.current || !ctx || !stream) { heard?.tap.close(); return; }
    const delay = this.delayOf(stream);
    const take: MicTake = new MicTake({
      ctx, stream, trackId, bounds, delay, transport, heard, after,
      // One without an end goes on in another, as long as it is recorded
      goesOn: bounds ? undefined : rest => { if (this.current) rest.tap.close(); else this.begin(trackId, undefined, rest); },
      released: () => {
        this.live.delete(take);
        if (this.current?.take === take) this.current = undefined; // it was full
        if (this.stream !== stream) this.letGo(stream);
      },
      finished: t => this.writers.forEach(cb => cb(t)),
    });
    this.live.add(take);
    this.current = { take, delay, trackId, bounds };
    this.moved = transport.lastJump;
  }

  /** The take being recorded, as far as it goes. */
  now(): TakeSoFar | undefined { return this.current?.take.soFar; }

  /** Goes on where the song was moved to, in a take of its own. One of a stretch or a clip has its place. */
  private follow() {
    const { current, transport: { lastJump: moved } } = this;
    if (moved === this.moved) return;
    this.moved = moved;
    if (!current || current.bounds || !moved) return;
    const { trackId } = current, ctx = this.host.ctx();
    this.endCurrent(Math.max(0, moved.at - (ctx?.currentTime ?? moved.at)));
    this.begin(trackId, undefined, undefined, moved.at);
  }

  /** Ends the take, and hands it on once all of it is in, if anything was recorded. */
  stop() { this.endCurrent(0); }

  /** Ends the take being recorded, so many seconds after its last moment has come in. */
  private endCurrent(tail: number) {
    const { current } = this;
    this.current = undefined;
    current?.take.end(Math.max(0, current.delay) + tail);
  }

  /** Switches a microphone off, unless a take still records it. */
  private letGo(stream: MediaStream) {
    if (![...this.live].some(t => t.stream === stream)) stream.getTracks().forEach(t => t.stop());
  }
}
