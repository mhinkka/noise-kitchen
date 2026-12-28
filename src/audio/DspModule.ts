// Base for modules whose sound is computed sample by sample in JavaScript (PLATE, MACRO).
import { AudioHost, AudioModule } from './AudioModule';

/** A sample-by-sample processor. The class must be self-contained: its source is also loaded alone into an AudioWorklet. */
export interface Dsp {
  /** Current settings; assigning fields changes them. */
  p: object;
  /** Processes one block: ins holds the input channels (missing ones read as silence); writes the outputs, more holding any beyond two. */
  process(ins: ArrayLike<Float32Array>, outL: Float32Array, outR: Float32Array, more: Float32Array[]): void;
  /** Silences all internal state at once. */
  clear(): void;
  /**
   * For effects that only answer what comes in: once the inputs have been at 0 V, and the outputs too quiet to hear,
   * for this many seconds, nothing more will come out. The processor is then left alone until something comes in.
   */
  readonly ringsOut?: number;
  /** Set by the host: sends a message back to the module (onDspMessage). Processors that report state call it. */
  post?: (msg: object) => void;
}

/** Constructor of a processor, given the sample rate. */
export type DspClass = new (sampleRate: number) => Dsp;

/**
 * A processor given as the source text of a Dsp class, such as user code (see core/scriptCode.ts).
 * It only ever runs in an AudioWorklet: it is never compiled on the page.
 */
export interface DspSource { source: string }

/** Whether the audio context can load AudioWorklet code at all. */
const ctxHasWorklet = (ctx: BaseAudioContext) => !!ctx.audioWorklet;

/** One AudioWorklet registration per audio context and processor; resolves false where the page may not load one. */
const registrations = new WeakMap<BaseAudioContext, Map<string, Promise<boolean>>>();

/**
 * The code that runs a Dsp in an AudioWorklet. A processor goes on, and is kept in memory, for as long as its process() returns true, even with
 * nothing connected to it: so it is told 'end' when its module is gone, lets go of the Dsp with all its sound, and returns false. See decision 184.
 */
export const processorCode = (dsp: DspClass | DspSource, name: string) => `const Dsp = (${'source' in dsp ? dsp.source : dsp.toString()});
registerProcessor(${JSON.stringify(name)}, class extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [{ name: 'awake', defaultValue: 1, minValue: 0, maxValue: 1, automationRate: 'k-rate' }]; }
  constructor(options) {
    super();
    this.dsp = new Dsp(sampleRate);
    Object.assign(this.dsp.p, options.processorOptions);
    this.dsp.post = m => this.port.postMessage(m);
    this.quiet = 0;
    this.port.onmessage = e => { if (!this.dsp) return; if (e.data === 'end') this.dsp = null; else if (e.data === 'clear') this.dsp.clear(); else Object.assign(this.dsp.p, e.data); };
  }
  process(inputs, outputs, params) {
    if (!this.dsp) return false;
    if (params.awake[0] < 0.5) return true; // resting: the outputs are silent as they come
    const out = outputs[0];
    const ins = inputs[0] || [], limit = (this.dsp.ringsOut || Infinity) * sampleRate;
    if (limit < Infinity) {
      if (!ins.every(c => c.every(v => v === 0))) this.quiet = 0;
      else if (this.quiet >= limit) return true;
    }
    this.dsp.process(ins, out[0], out[1] || out[0], out.slice(2));
    if (limit < Infinity) this.quiet = out.every(c => c.every(v => v < 5e-5 && v > -5e-5)) ? this.quiet + out[0].length : 0;
    return true;
  }
});`;

function register(ctx: BaseAudioContext, name: string, dsp: DspClass | DspSource): Promise<boolean> {
  let forCtx = registrations.get(ctx);
  if (!forCtx) registrations.set(ctx, (forCtx = new Map()));
  let p = forCtx.get(name);
  if (!p) {
    const src = processorCode(dsp, name);
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    p = (ctx.audioWorklet ? ctx.audioWorklet.addModule(url) : Promise.reject(new Error('no AudioWorklet'))).then(() => true, () => false);
    // Kept, the code would stay in memory for as long as the page is open, once more for every context
    void p.then(() => URL.revokeObjectURL(url));
    forCtx.set(name, p);
  }
  return p;
}

/**
 * A module built around a Dsp. Subclasses connect their inputs to dspIn (one merger input per
 * channel) and take the two processed channels from dspOut. The processor runs in an AudioWorklet,
 * or in a ScriptProcessor running the same code where the page may not load a worklet.
 */
export abstract class DspModule extends AudioModule {
  /** Merger whose inputs become the processor's input channels, in order. */
  protected readonly dspIn: ChannelMergerNode;
  /** Splitter with the processor's output channels (two unless the subclass asks for more). */
  protected readonly dspOut: ChannelSplitterNode;
  private send: (msg: object | 'clear') => void = () => {};
  private gone = false;
  private resting = false;
  /** The node running the processor, once it runs. */
  private processor?: AudioNode;
  /** Stops and starts the processor, once it runs. */
  private setAwake: (on: boolean) => void = () => {};

  private dsp: DspClass | DspSource | null = null;

  /**
   * Creates the processor's connections and starts loading it. name identifies the processor;
   * channels is its number of input channels; settings lists the knobs it receives as settings;
   * outCount is its number of output channels. dsp may be null when the subclass only knows its
   * processor later: it then calls loadDsp() once.
   */
  constructor(host: AudioHost, id: string, params: Record<string, number>,
    dsp: DspClass | DspSource | null, name: string, private readonly channels: number, private readonly settings: readonly string[],
    private readonly outCount = 2) {
    super(host, id, params);
    this.dspIn = this.own(new ChannelMergerNode(this.ctx, { numberOfInputs: channels }));
    this.dspOut = this.own(new ChannelSplitterNode(this.ctx, { numberOfOutputs: outCount }));
    if (dsp) this.loadDsp(dsp, name);
  }

  /** Starts loading the processor, once: the constructor does this unless it was given none. */
  protected loadDsp(dsp: DspClass | DspSource, name: string) {
    if (this.dsp) return;
    this.dsp = dsp;
    this.host.track(register(this.ctx, name, dsp).then(ok => { if (!this.gone) this.start(ok, name); }));
  }

  /** Stops the processor, which keeps its state and goes on from there. */
  rest(on: boolean) {
    if (on === this.resting) return;
    this.resting = on;
    this.setAwake(!on);
    // Connected to nothing, most browsers do not call it at all
    if (on) this.processor?.disconnect(this.host.silentSink); else this.processor?.connect(this.host.silentSink);
  }

  /**
   * Stops the processor along with every other node, for good. The port to it is closed as well: Firefox keeps a processor, and with it the whole audio context,
   * for as long as its port is open.
   */
  destroy() {
    this.gone = true;
    super.destroy();
    this.closePort();
  }
  private closePort: () => void = () => {};

  /** Silences the processor's internal state at once. */
  protected clearDsp() { this.send('clear'); }

  /** Sends changed settings to the processor: numbers, or anything else that can be copied to another thread. */
  protected setDsp(values: Record<string, unknown>) { this.send(values); }

  protected onParam(k: string, v: number) {
    if (this.settings.includes(k)) this.send({ [k]: v });
  }

  private start(worklet: boolean, name: string) {
    // Everything it must know from the start goes in with its making. A message would come some blocks late, and
    // until then a MACRO, say, would not know that Trig is patched, and strike by itself.
    const initial: Record<string, unknown> = Object.fromEntries(this.settings.map(k => [k, this.params[k]]));
    this.send = msg => { if (msg !== 'clear') Object.assign(initial, msg); };
    this.onDspReady();
    let node: AudioNode;
    if (worklet) {
      const w = new AudioWorkletNode(this.ctx, name, {
        numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [this.outCount], channelCount: this.channels, channelCountMode: 'explicit', processorOptions: initial,
      });
      this.send = msg => w.port.postMessage(msg);
      w.port.onmessage = e => { if (!this.gone) this.onDspMessage(e.data); };
      this.closePort = () => { w.port.onmessage = null; w.port.postMessage('end'); w.port.close(); };
      // A parameter, not a message: it arrives with the next block, so a note played by hand is not late
      const awake = w.parameters.get('awake')!;
      this.setAwake = on => { awake.value = on ? 1 : 0; };
      node = w;
    } else if (this.dsp && 'source' in this.dsp) {
      // Code given as text only runs in a worklet; here the module stays silent and says why
      this.onDspMessage({ error: ctxHasWorklet(this.ctx) ? 'The code could not be loaded: check it for mistakes.' : 'This browser cannot run code modules (it has no AudioWorklet).' });
      return;
    } else {
      const dsp = new (this.dsp as DspClass)(this.ctx.sampleRate);
      Object.assign(dsp.p, initial);
      dsp.post = m => { if (!this.gone) this.onDspMessage(m); };
      this.send = msg => { if (msg === 'clear') dsp.clear(); else Object.assign(dsp.p, msg); };
      const sp = this.ctx.createScriptProcessor(1024, this.channels, this.outCount);
      const ins: Float32Array[] = [];
      sp.onaudioprocess = e => {
        for (let c = 0; c < this.channels; c++) ins[c] = e.inputBuffer.getChannelData(c);
        const out = Array.from({ length: this.outCount }, (_, c) => e.outputBuffer.getChannelData(c));
        if (this.resting) for (const o of out) o.fill(0);
        else dsp.process(ins, out[0], out[1], out.slice(2));
      };
      this.closePort = () => { sp.onaudioprocess = null; };
      node = sp;
    }
    this.own(node);
    this.setAwake(!this.resting);
    this.dspIn.connect(node).connect(this.dspOut);
    this.processor = node;
    if (!this.resting) node.connect(this.host.silentSink); // keeps it running even with nothing patched to the outputs
  }

  /** Called as the processor is about to be made, to send settings that are not knobs. */
  protected onDspReady() { /* nothing by default */ }

  /** Receives a message the processor sent with post(). */
  protected onDspMessage(_msg: object) { /* nothing by default */ }
}
