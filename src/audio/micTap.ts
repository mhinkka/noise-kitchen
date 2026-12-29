// The sound of a microphone, handed over in chunks, each with the time of its first frame on the audio clock. An AudioWorklet collects it.
// Takes are recorded from one (micTake.ts), and one is listened to for someone to begin (soundListener.ts), which a take can then go on with.
/** The processor's name; one registration per audio context. */
const PROCESSOR = 'nk-take';
/** Mixes the input to one channel and posts it in chunks of up to 4096 frames, each with its time. Told 'end', it posts what it still has, and then 'ended'. */
const SOURCE = `registerProcessor('${PROCESSOR}', class extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(4096); this.n = 0; this.t = 0; this.on = true;
    this.port.onmessage = e => { if (e.data === 'end') { this.flush(); this.on = false; this.port.postMessage('ended'); } }; }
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

/** Loads the processor into an audio context, once. */
export function registerTakes(ctx: AudioContext): Promise<void> {
  let p = registered.get(ctx);
  if (!p) {
    const url = URL.createObjectURL(new Blob([SOURCE], { type: 'text/javascript' }));
    p = ctx.audioWorklet ? ctx.audioWorklet.addModule(url) : Promise.reject(new Error('no AudioWorklet'));
    void p.catch(() => {}).then(() => URL.revokeObjectURL(url));
    registered.set(ctx, p);
  }
  return p;
}

/** How long the processor may take to hand over the last of the sound, in ms. One whose context is closed or held never answers. */
const LAST_WAIT = 300;

/** Some sound of one channel, and the audio time of its first frame. */
export interface Chunk { t: number; data: Float32Array }

/** Takes the sound of a microphone, or of a node, from the moment it is made. */
export class MicTap {
  private readonly source: AudioNode;
  private readonly node: AudioWorkletNode;
  private readonly sink: GainNode;
  private ended?: () => void;

  constructor(readonly ctx: AudioContext, from: MediaStream | AudioNode) {
    this.source = 'connect' in from ? from : new MediaStreamAudioSourceNode(ctx, { mediaStream: from });
    this.node = new AudioWorkletNode(ctx, PROCESSOR, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
    // A node is run only while it leads to the speakers: silently here
    this.sink = new GainNode(ctx, { gain: 0 });
    this.source.connect(this.node).connect(this.sink).connect(ctx.destination);
  }

  /** Gives every chunk to onChunk, in the place of whoever got them before. onEnd: called once all is in after end(). */
  listen(onChunk: (c: Chunk) => void, onEnd?: () => void) {
    this.ended = onEnd;
    this.node.port.onmessage = e => { const m = e.data as Chunk | 'ended'; if (m === 'ended') onEnd?.(); else onChunk(m); };
  }

  /** Asks for the last of the sound. */
  end() {
    this.node.port.postMessage('end');
    setTimeout(() => this.ended?.(), LAST_WAIT);
  }

  /** Lets go of the microphone, and gives nothing more. */
  close() {
    this.ended = undefined;
    this.node.port.onmessage = null;
    this.source.disconnect(this.node); // a node goes on into the rest
    this.node.disconnect();
    this.sink.disconnect();
  }
}
