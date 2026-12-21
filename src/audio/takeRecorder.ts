// Recording a voice or an instrument from the microphone onto a track, as an audio clip. An AudioWorklet hands over the sound in chunks,
// each with the time of its first frame on the audio clock, which places the take in the song to the frame. What was played along to
// came out of the speakers late, and the microphone's sound reaches the clock late too: both delays are taken off (see delays).
import { secondsBetween } from '../core/songTime';
import type { BeatRange } from '../core/passage';
import { openMicrophone } from './microphone';
import { encodeBuffer } from './Recorder';
import { MAX_BYTES } from './samples';
import type { Transport } from './transport';

/** The processor's name; one registration per audio context. */
const PROCESSOR = 'nk-take';
/** Mixes the input to one channel and posts it in chunks of up to 4096 frames, each with its time, until told 'end'. */
const SOURCE = `registerProcessor('${PROCESSOR}', class extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(4096); this.n = 0; this.t = 0; this.on = true;
    this.port.onmessage = e => { if (e.data === 'end') { this.flush(); this.on = false; } }; }
  flush() { if (this.n) { this.port.postMessage({ t: this.t, data: this.buf.slice(0, this.n) }); this.n = 0; } }
  process(inputs) {
    if (!this.on) return false;
    const ch = inputs[0];
    if (!ch || !ch.length) return true;
    if (this.n === 0) this.t = currentTime;
    for (let i = 0; i < ch[0].length; i++) { let v = 0; for (const c of ch) v += c[i]; this.buf[this.n++] = v / ch.length; }
    if (this.n + 128 > this.buf.length) this.flush();
    return true;
  }
});`;
const registered = new WeakMap<BaseAudioContext, Promise<void>>();
function register(ctx: AudioContext): Promise<void> {
  let p = registered.get(ctx);
  if (!p) {
    const url = URL.createObjectURL(new Blob([SOURCE], { type: 'text/javascript' }));
    p = ctx.audioWorklet ? ctx.audioWorklet.addModule(url) : Promise.reject(new Error('no AudioWorklet'));
    registered.set(ctx, p);
  }
  return p;
}

/** The most frames a take holds: what fits in a stored recording as 16-bit mono WAV. */
const maxFrames = (rate: number) => Math.floor((MAX_BYTES - 44) / 2 / rate) * rate;
/** How long recording goes on after the song stops, in seconds, for what was played up to then to come in. */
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
  /** Whether it was cut short, being as long as a recording may be. */
  full: boolean;
}

/** What the take recorder is doing. */
export interface TakeState { recording: boolean }

/** Records takes from the microphone onto the armed track while the song plays. */
export class TakeRecorder {
  private current: TakeState = { recording: false };
  private stream?: MediaStream;
  private node?: AudioWorkletNode;
  private source?: MediaStreamAudioSourceNode;
  private sink?: GainNode;
  private chunks: Float32Array[] = [];
  private frames = 0;
  private trackId = '';
  private bounds?: BeatRange;
  /** Where the take starts: on the audio clock as heard, and in the song. Undefined until the song has started. */
  private start?: { time: number; beat: number };
  private delay = 0;
  private full = false;
  private readonly listeners = new Set<() => void>();
  private readonly writers = new Set<(t: FinishedTake) => void>();

  constructor(private readonly host: TakeHost, private readonly transport: Transport) {
    // The song stopping ends a take, a moment later, for what was played up to the end to come in
    transport.subscribe(() => { if (this.current.recording && !transport.playing) setTimeout(() => this.stop(), (this.delay + TAIL) * 1000); });
  }

  readonly state = () => this.current;
  readonly subscribe = (cb: () => void) => { this.listeners.add(cb); return () => { this.listeners.delete(cb); }; };
  /** Calls cb with each take once it is complete. Returns a function that stops listening. */
  readonly onTake = (cb: (t: FinishedTake) => void) => { this.writers.add(cb); return () => { this.writers.delete(cb); }; };
  private change(next: TakeState) { this.current = next; this.listeners.forEach(cb => cb()); }

  /** Opens the microphone, which the browser may ask the person about, and gets ready to record. Throws if it cannot. */
  async open() {
    const ctx = this.host.ctx();
    if (!ctx) throw new Error('Recordings can be made only while the sound runs.');
    if (!this.stream || !this.stream.active) {
      this.stream = await openMicrophone(true);
      this.source = undefined;
    }
    await register(ctx);
  }

  /** Lets go of the microphone, which the browser shows as no longer in use. */
  close() {
    this.stop();
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = this.source = undefined;
  }

  /** Starts a take on a track, from the microphone opened with open(). To be called before the song plays. bounds: the beats to record, if not all. */
  begin(trackId: string, bounds?: BeatRange) {
    const ctx = this.host.ctx();
    if (this.current.recording || !ctx || !this.stream) return;
    const input = this.stream.getAudioTracks()[0]?.getSettings() as MediaTrackSettings & { latency?: number };
    this.delay = Math.min(MAX_DELAY, Math.max(0, this.host.outputDelay()) + Math.max(0, input?.latency ?? 0)) + this.host.correction();
    this.trackId = trackId;
    this.bounds = bounds;
    this.chunks = [];
    this.frames = 0;
    this.start = undefined;
    this.full = false;
    this.source ??= new MediaStreamAudioSourceNode(ctx, { mediaStream: this.stream });
    this.node = new AudioWorkletNode(ctx, PROCESSOR, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
    // A node is run only while it leads to the speakers: silently here
    this.sink = new GainNode(ctx, { gain: 0 });
    this.source.connect(this.node).connect(this.sink).connect(ctx.destination);
    this.node.port.onmessage = e => this.take(e.data as { t: number; data: Float32Array }, ctx.sampleRate);
    this.change({ recording: true });
  }

  /** Ends the take and hands it on, if anything was recorded. */
  stop() {
    if (!this.current.recording) return;
    const ctx = this.host.ctx();
    this.node?.port.postMessage('end');
    if (this.node) { this.source?.disconnect(this.node); this.node.port.onmessage = null; this.node.disconnect(); }
    this.sink?.disconnect();
    this.node = this.sink = undefined;
    this.change({ recording: false });
    if (!ctx || !this.start || !this.frames) return;
    const rate = ctx.sampleRate, buf = new AudioBuffer({ length: this.frames, sampleRate: rate, numberOfChannels: 1 });
    let at = 0;
    for (const c of this.chunks) { buf.copyToChannel(c, 0, at); at += c.length; }
    this.chunks = [];
    void encodeBuffer(buf, { format: 'wav16', mono: true, kbps: 0, waitForSound: false, prefix: '' }).arrayBuffer().then(wav => {
      const { loop } = this.transport, beat = this.start!.beat;
      const until = Math.min(this.bounds?.to ?? Infinity, loop && beat < loop.end ? loop.end : Infinity);
      const take: FinishedTake = { trackId: this.trackId, wav, secs: this.frames / rate, beat, ...(until < Infinity ? { until } : {}), full: this.full };
      this.writers.forEach(cb => cb(take));
    });
  }

  /** Takes a chunk: what came before the song started, in the count-in, is left out; the first frame after it fixes where the take is. */
  private take(chunk: { t: number; data: Float32Array }, rate: number) {
    if (!this.current.recording) return;
    const heard = chunk.t - this.delay;
    let { data } = chunk;
    if (!this.start) {
      const { startsAt } = this.transport, end = heard + data.length / rate;
      if (startsAt === undefined || end <= startsAt) return;
      const skip = Math.max(0, Math.ceil((startsAt - heard) * rate - 1e-6)); // a hair over a frame is rounding, not a frame
      data = data.subarray(skip);
      const time = heard + skip / rate;
      // The transport knows the beat only of the last moment, so the place is fixed as the first chunk comes in
      let beat = this.transport.beatOf(time);
      if (this.bounds && beat < this.bounds.from) {
        // A passage counts in before its start: the take starts with it
        const cut = Math.round(secondsBetween(this.transport.tempo, beat, this.bounds.from) * rate);
        data = data.subarray(Math.min(data.length, cut));
        beat = this.bounds.from;
      }
      this.start = { time, beat };
    }
    const room = maxFrames(rate) - this.frames;
    if (data.length > room) { data = data.subarray(0, room); this.full = true; }
    if (data.length) { this.chunks.push(data.slice()); this.frames += data.length; }
    if (this.full) this.stop();
  }
}
