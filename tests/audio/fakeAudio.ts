// A stand-in for the browser's Web Audio API, enough to run the audio engine in Node: contexts that
// count their nodes, and nodes that remember what they are connected to. Any property a test does not
// set reads as a do-nothing value that works as an AudioParam, a number (0) or a method.

import { vi } from 'vitest';

/** A value that does nothing whatever is done with it. */
const anything: unknown = new Proxy(function () { /* call: nothing */ }, {
  get: (_t, p) => (p === Symbol.toPrimitive ? () => 0 : p === 'value' ? 0 : p === 'then' ? undefined : anything),
  apply: () => anything,
  set: () => true,
});

/** Wraps an object so that properties it does not have read as `anything`. */
const lenient = <T extends object>(o: T): T => new Proxy(o, {
  get: (t, p, r) => (p in t || typeof p === 'symbol' ? Reflect.get(t, p, r) : anything),
});

/** A node: records connections and whether it was disconnected or stopped. */
export class FakeNode {
  readonly connections: unknown[] = [];
  disconnected = false;
  started = false;
  stopped = false;
  readonly port = { postMessage() { /* nothing */ }, onmessage: null, close() { /* nothing */ } };
  /** Options are not kept: every setting and AudioParam reads as `anything`. */
  constructor(readonly context: FakeContext) {
    const node = lenient(this);
    context.nodes.push(node);
    return node;
  }
  connect(dst: unknown) { this.connections.push(dst); return dst; }
  disconnect() { this.disconnected = true; }
  start() { this.started = true; }
  stop() { this.stopped = true; }
  addEventListener() { /* nothing */ }
  removeEventListener() { /* nothing */ }
}

/** An audio buffer of silence. */
export class FakeBuffer {
  readonly length: number;
  readonly numberOfChannels: number;
  readonly sampleRate: number;
  private readonly data: Float32Array[];
  constructor(o: { length: number; numberOfChannels?: number; sampleRate: number }) {
    this.length = o.length; this.numberOfChannels = o.numberOfChannels ?? 1; this.sampleRate = o.sampleRate;
    this.data = Array.from({ length: this.numberOfChannels }, () => new Float32Array(o.length));
  }
  get duration() { return this.length / this.sampleRate; }
  getChannelData(c: number) { return this.data[c]; }
  copyToChannel(src: Float32Array, c: number, at = 0) { this.data[c].set(src, at); }
}

/** A live audio context: running from the start, counting the nodes made on it. */
export class FakeContext {
  readonly nodes: FakeNode[] = [];
  readonly sampleRate: number;
  state: 'running' | 'suspended' | 'closed' = 'running';
  currentTime = 0;
  readonly destination: FakeNode;
  readonly audioWorklet = { addModule: async () => { /* loaded */ } };
  private readonly listeners = new Set<() => void>();
  constructor(o?: { sampleRate?: number }) {
    this.sampleRate = o?.sampleRate ?? 48000;
    this.destination = new FakeNode(this);
    FakeContext.made.push(this);
    return new Proxy(this, {
      get: (t, p, r) => {
        if (p in t || typeof p === 'symbol') return Reflect.get(t, p, r);
        if (p === 'createBuffer') return (ch: number, length: number, sampleRate: number) => new FakeBuffer({ numberOfChannels: ch, length, sampleRate });
        if (typeof p === 'string' && p.startsWith('create')) return () => new FakeNode(t);
        return anything;
      },
    });
  }
  /** Every context made, oldest first. */
  static made: FakeContext[] = [];
  addEventListener(_: string, cb: () => void) { this.listeners.add(cb); }
  removeEventListener(_: string, cb: () => void) { this.listeners.delete(cb); }
  private set(state: FakeContext['state']) { this.state = state; this.listeners.forEach(l => l()); }
  async resume() { if (this.state !== 'closed') this.set('running'); }
  async suspend() { if (this.state !== 'closed') this.set('suspended'); }
  async close() { this.set('closed'); }
  getOutputTimestamp() { return { contextTime: this.currentTime, performanceTime: 0 }; }
  async decodeAudioData() { return new FakeBuffer({ length: 1, sampleRate: this.sampleRate }); }
}

/** Puts the fakes in place of the browser's Web Audio classes, with the bits of window and document the engine uses. */
export function installFakeAudio() {
  const g = globalThis as Record<string, unknown>;
  const nodeTypes = ['AudioNode', 'GainNode', 'BiquadFilterNode', 'DelayNode', 'DynamicsCompressorNode', 'WaveShaperNode',
    'StereoPannerNode', 'ChannelMergerNode', 'ChannelSplitterNode', 'AnalyserNode', 'ConvolverNode', 'AudioWorkletNode',
    'IIRFilterNode', 'PannerNode', 'ScriptProcessorNode', 'MediaStreamAudioSourceNode', 'PeriodicWave'];
  for (const t of nodeTypes) g[t] = class extends FakeNode {};
  // Sources share a base class, which the engine checks for when it stops them
  class Source extends FakeNode {}
  g.AudioScheduledSourceNode = Source;
  for (const t of ['OscillatorNode', 'ConstantSourceNode', 'AudioBufferSourceNode']) g[t] = class extends Source {};
  g.AudioBuffer = FakeBuffer;
  g.BaseAudioContext = FakeContext;
  g.AudioContext = FakeContext;
  g.window ??= globalThis;
  // Node before 21 has no navigator; a desktop browser's, so the engine does not take this for an iPad
  if (typeof g.navigator === 'undefined') g.navigator = { userAgent: 'Node', maxTouchPoints: 0 };
  g.document ??= { visibilityState: 'visible', addEventListener() { /* nothing */ }, removeEventListener() { /* nothing */ } };
  const store = new Map<string, string>();
  g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } };
}

/** Restarts an engine's audio as renew() does, without really waiting for the pause it makes. */
export async function renewed(engine: { renew(): Promise<void> }) {
  vi.useFakeTimers();
  try {
    const done = engine.renew();
    await vi.advanceTimersByTimeAsync(0); // the old context is closed
    await vi.advanceTimersToNextTimerAsync(); // the pause, and no longer: the engine would play on
    await done;
  } finally { vi.useRealTimers(); }
}
