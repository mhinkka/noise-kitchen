// Base class for the audio side of every module.
import type { ModuleState } from '../core/types';
import type { FedSignal } from './fedSignal';
import { glide, SMOOTH } from './glide';
import type { SongClock } from './songClock';

/** Called when a gate goes high (on) or low, at audio-clock time t. */
export type GateHandler = (on: boolean, t: number) => void;

/** What a module needs from the engine that hosts it. */
export interface AudioHost {
  /** The audio context: a live AudioContext, or an OfflineAudioContext when rendering to a file. */
  readonly ctx: BaseAudioContext;
  /** Where audible output goes: the master limiter. */
  readonly speakers: AudioNode;
  /** A silent destination that keeps analysers running without being heard. */
  readonly silentSink: AudioNode;
  /** The song playing around the module, for sequencers that keep to it (see SongFollower). */
  readonly song: SongClock;
  /** Starts audio if the browser has it suspended. */
  resume(): void;
  /**
   * Sends a gate edge from one module's output to every input patched to it. voice: the channel of a
   * polyphonic cable the edge belongs to; left out for a mono gate.
   */
  emitGate(moduleId: string, port: string, on: boolean, t: number, voice?: number): void;
  /** Tells the inputs patched to an output of a gate that is left out, so that those that count move on all the same (see AudioModule.quietly). voice: as for emitGate. */
  emitSkipped(moduleId: string, port: string, t: number, voice?: number): void;
  /**
   * The voltage that what is patched into an input will have at audio time t, which may lie a little ahead. voice: the channel of a
   * polyphonic cable. undefined when the module there does not know (see AudioModule.plannedVolts).
   */
  sourceVolts(moduleId: string, port: string, voice: number, t: number): number | undefined;
  /** Tells of a note played live on a module, for recording it. vel: 0–1, where 0 is the note's release. */
  notePlayed(moduleId: string, pitch: number, vel: number, t: number): void;
  /** Tells of a wheel of a MIDI keyboard moved live on a module, for recording it: a bend in semitones, or modulation from 0 to 1. */
  wheelMoved?(moduleId: string, kind: 'bend' | 'mod', value: number, t: number): void;
  /** Tells that a module idle until now (see AudioModule.idleAt) is not any more, at once when its gate opens. */
  stirred(moduleId: string): void;
  /**
   * Tells the engine about work a module must finish before it makes its sound, such as loading a
   * sample or an AudioWorklet. An offline render waits for it before it starts.
   */
  track(work: Promise<unknown>): void;
  /**
   * The sound other tracks send to this one, for RETURN (see core/sends.ts): two channels at full scale ±1. Only a track's strip has
   * it; elsewhere it is missing.
   */
  sendReturn?(): AudioNode;
  /** The recordings on the track, for INPUT: two channels at full scale ±1. Only a track's strip has them. */
  recordings?(): AudioNode;
}

/** A voltage on a gate input opens the gate at GATE_ON volts or more and closes it at GATE_OFF or less. */
const GATE_ON = 1, GATE_OFF = 0.1;
/** Samples kept for reading gate voltages: more than the time between two scans. */
const GATE_SCAN_SIZE = 4096;
/** The source name used in receiveGate() for edges read from voltage. */
const VOLTAGE = 'voltage';

/** Reads the voltage arriving on a gate input as a gate, like a Schmitt trigger. */
interface GateReader { analyser: AnalyserNode; high: boolean }

/**
 * A module's audio graph. Subclasses build their nodes in the constructor with the protected
 * helpers, declare ports with input(), output() and gateInput(), and react to knobs in onParam().
 * The engine talks to every module only through the public methods here.
 */
export abstract class AudioModule {
  /** Current knob values, updated before onParam() is called. */
  protected readonly params: Record<string, number>;
  private readonly inputs = new Map<string, GainNode>();
  private readonly outputs = new Map<string, AudioNode>();
  private readonly gateHandlers = new Map<string, GateHandler>();
  private readonly gateReaders = new Map<string, GateReader>();
  private readonly gateOutputs = new Set<string>();
  /** The gate inputs that count what arrives, and whether what the module does now is only to keep count. */
  private readonly counting = new Set<string>();
  private keepingCount = false;
  private readonly gateScanBuf = new Float32Array(GATE_SCAN_SIZE);
  private lastGateScan = -1;
  /** Per gate input, the sources (cables, or the panel) whose gate is currently high. */
  private readonly gatesHigh = new Map<string, Set<string>>();
  private readonly patched = new Set<string>();
  private readonly patchedOut = new Set<string>();
  private readonly nodes: AudioNode[] = [];

  /** The own values of the knobs that follow a line now (see drive). */
  private readonly driven = new Map<string, number>();

  /** Creates the module. host is the engine; params are its starting knob values. */
  constructor(protected readonly host: AudioHost, readonly id: string, params: Record<string, number>) {
    this.params = { ...params };
  }

  // ── Engine interface ────────────────────────────────────────────

  /** Applies every starting parameter. The engine calls it once, right after construction. */
  init() {
    for (const [k, v] of Object.entries(this.params)) this.onParam(k, v);
  }

  /** Brings the module in line with its state in the patch, applying only parameters that changed. A knob that is driven keeps to its line. */
  update(state: ModuleState) {
    for (const [k, v] of Object.entries(state.params)) {
      if (this.driven.has(k)) this.driven.set(k, v); else this.setParam(k, v);
    }
  }

  /**
   * Holds a knob at a value over its own, for a line it follows along the song; undefined gives it back. at: the audio time the value is
   * due, for a knob marked timed, which glides there in a straight slope (see follow).
   */
  drive(k: string, v: number | undefined, at?: number) {
    const own = this.driven.get(k);
    if (v === undefined) {
      if (own === undefined) return;
      this.driven.delete(k);
      this.setParam(k, own);
      return;
    }
    if (own === undefined) this.driven.set(k, this.params[k]);
    this.due = at;
    try { this.setParam(k, v); } finally { this.due = undefined; }
  }

  /** While onParam runs for a line's value with a time, the time it is due. */
  private due?: number;

  private setParam(k: string, v: number) {
    if (this.params[k] === v) return;
    this.params[k] = v;
    this.onParam(k, v);
  }

  /** The node that feeds an input port, or undefined if there is no such port. */
  inputNode(port: string): AudioNode | undefined { return this.inputs.get(port); }

  /** Tells how many channels an input is about to be given, before each cable into it is joined: for a module that takes notes apart by itself (see ModuleDef.apartBy). */
  setInputChannels(_port: string, _n: number) { /* nothing by default */ }

  /** Tells each voice of a polyphonic module, once all are made, which is the first: for what they decide together. */
  joinVoices(_first: AudioModule) { /* nothing by default */ }

  /** The node behind an output port, or undefined if there is no such port. */
  outputNode(port: string): AudioNode | undefined { return this.outputs.get(port); }

  /** Tells the module whether at least one cable is plugged into an input port. */
  setPatched(port: string, on: boolean) {
    if (on === this.patched.has(port)) return;
    if (on) this.patched.add(port); else this.patched.delete(port);
    this.onPatched(port, on);
  }

  /** Whether at least one cable is plugged into the input port. */
  isPatched(port: string) { return this.patched.has(port); }

  /** Tells the module whether at least one cable is plugged into an output port. */
  setOutputPatched(port: string, on: boolean) {
    if (on === this.patchedOut.has(port)) return;
    if (on) this.patchedOut.add(port); else this.patchedOut.delete(port);
    this.onOutputPatched(port, on);
  }

  /** Whether at least one cable is plugged into the output port. */
  isOutputPatched(port: string) { return this.patchedOut.has(port); }
  /** Whether a cable is plugged into any output. */
  anyOutputPatched() { return this.patchedOut.size > 0; }

  /**
   * Delivers a gate edge from one source (a cable id, or any name for a panel button) to a gate input.
   * With several sources the input acts as their OR: every rising edge (re)triggers, and the gate
   * falls only when no source is high any more. Ignored for ports without a gate handler.
   * voice: the channel of a polyphonic cable the edge came on. A module with one voice ORs every
   * channel together (the engine gives each channel its own source name); see PolyModule for several.
   */
  receiveGate(port: string, on: boolean, t: number, source = 'panel', _voice?: number) {
    const handler = this.gateHandlers.get(port);
    if (!handler) return;
    let high = this.gatesHigh.get(port);
    if (!high) this.gatesHigh.set(port, (high = new Set()));
    if (on) { high.add(source); handler(true, t); return; }
    if (!high.delete(source) || high.size > 0) return;
    handler(false, t);
  }

  /** Whether an input port is a gate input. */
  isGateInput(port: string) { return this.gateHandlers.has(port); }

  /** Whether an output port is a gate output, whose edges reach gate inputs as events. */
  isGateOutput(port: string) { return this.gateOutputs.has(port); }

  /**
   * Turns the voltage arriving on each gate input into gate edges: high at 1 V or more, low again at
   * 0.1 V or less. Edges are dated to the sample where they happened, so they land up to one scan late.
   * The engine calls it about every 25 ms, before tick().
   */
  scanGates(now: number) {
    const sr = this.ctx.sampleRate;
    const fresh = this.lastGateScan < 0 ? 0 : Math.min(GATE_SCAN_SIZE, Math.round((now - this.lastGateScan) * sr));
    this.lastGateScan = now;
    for (const [port, r] of this.gateReaders) {
      if (!this.patched.has(port) && !r.high) continue;
      r.analyser.getFloatTimeDomainData(this.gateScanBuf);
      for (let i = GATE_SCAN_SIZE - fresh; i < GATE_SCAN_SIZE; i++) {
        const v = this.gateScanBuf[i];
        if (r.high ? v > GATE_OFF : v < GATE_ON) continue;
        r.high = !r.high;
        this.receiveGate(port, r.high, now - (GATE_SCAN_SIZE - 1 - i) / sr, VOLTAGE);
      }
    }
  }

  /** Called about every 25 ms with the audio clock time, for modules that schedule ahead. */
  tick(_now: number) { /* most modules need no clock */ }

  /**
   * Whether every output is at 0 V at time now and stays there until the next gate, as an envelope's that has run out.
   * A module that says so must call host.stirred() when a gate changes it.
   */
  idleAt(_now: number) { return false; }

  /** The voltage an output will have at audio time t, from modules that schedule notes ahead; undefined from all others. voice: the channel of a polyphonic output. */
  plannedVolts(_port: string, _voice: number, _t: number): number | undefined { return undefined; }

  /** What an input gets without a cable now, from the track or the song, as a voltage; null where nothing comes that way. */
  fed(_port: string): FedSignal | null { return null; }

  /** Stops computing, or goes on, for modules marked rests in their definition (see VoiceRest). What is connected to nothing costs nothing. */
  rest(_on: boolean) { /* a module of browser nodes rests by itself once its outputs are unplugged */ }

  /** Told that the sound of some samples came or went in this browser, for modules that play samples. */
  samplesChanged(_ids: ReadonlySet<string>) { /* most play none */ }

  /** Stops and disconnects every node the module created. */
  destroy() {
    for (const n of this.nodes) {
      try { n.disconnect(); } catch { /* already gone */ }
      if (n instanceof AudioScheduledSourceNode) try { n.stop(); } catch { /* not started */ }
    }
  }

  // ── Hooks for subclasses ────────────────────────────────────────

  /** Reacts to a changed parameter. params already holds the new value. */
  protected onParam(_key: string, _value: number) { /* no parameters by default */ }

  /** Reacts to an input port gaining its first cable or losing its last one. */
  protected onPatched(_port: string, _on: boolean) { /* nothing by default */ }

  /** Reacts to an output port gaining its first cable or losing its last one. */
  protected onOutputPatched(_port: string, _on: boolean) { /* nothing by default */ }

  // ── Building blocks for subclasses ──────────────────────────────

  /** The audio context. */
  protected get ctx() { return this.host.ctx; }

  /**
   * Whether the module is in the middle of something a restart of the audio would lose, such as a
   * recording. The engine does not restart the audio by itself while any module is busy.
   */
  busy() { return false; }

  /** Registers a node so destroy() cleans it up, starting source nodes unless start is false. Returns the node. */
  protected own<T extends AudioNode>(node: T, start = true): T {
    this.nodes.push(node);
    if (start && node instanceof AudioScheduledSourceNode) node.start();
    return node;
  }

  /** Forgets a node destroy() would clean up, once the module has stopped using it. */
  protected disown(node: AudioNode) {
    const i = this.nodes.indexOf(node);
    if (i >= 0) this.nodes.splice(i, 1);
  }

  /** A new owned gain node. */
  protected gain(gain = 1) { return this.own(new GainNode(this.ctx, { gain })); }

  /** A new owned, running constant source: a settable DC voltage. */
  protected constant(offset = 0) { return this.own(new ConstantSourceNode(this.ctx, { offset })); }

  /** A new owned analyser fed by source, kept running through the silent sink. */
  protected analyser(source: AudioNode, fftSize: number, outputIndex = 0) {
    const a = this.own(new AnalyserNode(this.ctx, { fftSize }));
    source.connect(a, outputIndex);
    a.connect(this.host.silentSink);
    return a;
  }

  /** Declares an input port and returns the unity-gain node that cables connect to. */
  protected input(port: string) {
    const g = this.gain(1);
    this.inputs.set(port, g);
    return g;
  }

  /** A node that takes n channels just as they come, and the splitter behind it, with one output for each. A narrower cable fills the first. */
  protected channelJack(n: number) {
    const jack = this.own(new GainNode(this.ctx, { channelCount: n, channelCountMode: 'explicit', channelInterpretation: 'discrete' }));
    const split = this.own(new ChannelSplitterNode(this.ctx, { numberOfOutputs: n }));
    jack.connect(split);
    return { jack, split };
  }

  /** Declares an input that hands a module with one voice every channel of a polyphonic cable, where others get their sum. Its def entry is a polyPort. Returns the channels. */
  protected wideInput(port: string, n: number): ChannelSplitterNode {
    const { jack, split } = this.channelJack(n);
    this.inputs.set(port, jack);
    return split;
  }

  /** Declares an output port backed by node, and returns the node. */
  protected output<T extends AudioNode>(port: string, node: T): T {
    this.outputs.set(port, node);
    return node;
  }

  /**
   * Declares a gate input. Edges from patched gate outputs, and edges read from the voltage of any
   * other cable (see scanGates), go to handler.
   */
  protected gateInput(port: string, handler: GateHandler) {
    this.gateReaders.set(port, { analyser: this.analyser(this.input(port), GATE_SCAN_SIZE), high: false });
    this.gateHandlers.set(port, handler);
  }

  /** Declares a gate input that counts, as a sequencer's Clock and Reset: it hears of gates left out too, and handles them quietly. */
  protected countInput(port: string, handler: GateHandler) {
    this.gateInput(port, handler);
    this.counting.add(port);
  }

  /** Whether what the module does now is not to be heard. */
  protected get unheard() { return this.keepingCount; }

  /**
   * Does what a step does. quiet: the step is left out, as the track has no note there: no gate rises, but whatever counts them, here and
   * in the modules patched after it, keeps its place in the song (decision 204).
   */
  protected quietly(quiet: boolean, act: () => void) {
    const was = this.keepingCount;
    this.keepingCount = quiet;
    try { act(); } finally { this.keepingCount = was; }
  }

  /** A gate that was left out, at time t. voice: its channel of a polyphonic cable. */
  receiveSkipped(port: string, t: number, _voice?: number) {
    const handler = this.counting.has(port) && this.gateHandlers.get(port);
    if (handler) this.quietly(true, () => handler(true, t));
  }

  /** Declares a gate output: a constant source switched between 0 and 10 V by sendGate(). */
  protected gateOutput(port: string) {
    this.gateOutputs.add(port);
    return this.output(port, this.constant(0));
  }

  /** Raises or lowers a gate output at time t and tells every patched gate input. Quietly it rises for those that count only. */
  protected sendGate(port: string, on: boolean, t: number) {
    if (on && this.keepingCount) { this.host.emitSkipped(this.id, port, t); return; }
    (this.outputs.get(port) as ConstantSourceNode).offset.setValueAtTime(on ? 10 : 0, t);
    this.host.emitGate(this.id, port, on, t);
  }

  /** Lowers a gate output at time t, dropping everything scheduled on it after that. */
  protected dropGate(port: string, t: number) {
    (this.outputs.get(port) as ConstantSourceNode).offset.cancelScheduledValues(t);
    this.sendGate(port, false, t);
  }

  /**
   * Declares a polyphonic output: one cable carrying each of nodes on its own channel. Its def entry
   * should be a polyPort with as many voices. Returns the merger behind the jack.
   */
  protected polyOutput(port: string, nodes: AudioNode[]) {
    const merge = this.own(new ChannelMergerNode(this.ctx, { numberOfInputs: nodes.length }));
    nodes.forEach((n, i) => n.connect(merge, 0, i));
    return this.output(port, merge);
  }

  /**
   * Declares a polyphonic gate output over existing gate voltages (such as the constants behind mono
   * gate outputs). Its edges are sent with sendPolyGate().
   */
  protected polyGateOutput(port: string, gates: AudioNode[]) {
    this.gateOutputs.add(port);
    return this.polyOutput(port, gates);
  }

  /** Tells the gate inputs patched to a polyphonic gate output that one voice's gate rose or fell. */
  protected sendPolyGate(port: string, voice: number, on: boolean, t: number) {
    this.host.emitGate(this.id, port, on, t, voice);
  }

  /** Glides an audio parameter to a new value without clicks; before any sound is made, it is there at once. */
  protected smooth(p: AudioParam, value: number, time = SMOOTH) {
    glide(p, value, this.ctx.currentTime, time);
  }

  /**
   * Moves an audio parameter for a knob marked timed: straight to a line's value by the time it is due, so that a line moves it in one
   * slope from tick to tick and not in steps; otherwise as smooth does. time: smooth's glide.
   */
  protected follow(p: AudioParam, value: number, time = SMOOTH) {
    const now = this.ctx.currentTime, end = this.slopes.get(p);
    if (this.due === undefined) {
      if (end !== undefined) { this.slopes.delete(p); this.holdParam(p, now); }
      this.smooth(p, value, time);
      return;
    }
    // Each slope starts where the last one ends. Cancelling would take the last one away, as it ends about now, and the value would jump back
    // (measured: a 1 kHz tone through DELAY swept in 4 s had a ripple of −36 dB in steps, −67 dB in slopes, and worse than steps with a cancel)
    const due = Math.max(this.due, now);
    if (end === undefined || due <= end) this.holdParam(p, now);
    p.linearRampToValueAtTime(value, due);
    this.slopes.set(p, due);
  }

  /** Where the slopes of follow end, for each audio parameter that is following a line now. */
  private readonly slopes = new Map<AudioParam, number>();

  /** Clears what is scheduled on an audio parameter, holding it where it is now. */
  private holdParam(p: AudioParam, now: number) {
    p.cancelScheduledValues(now);
    p.setValueAtTime(p.value, now);
  }

  /**
   * Sets an audio parameter at once, clearing anything scheduled on it, so it holds a plain value again.
   * For parameters where a jump cannot click, such as an oscillator's frequency: Firefox treats a
   * parameter with any scheduled change as changing on every sample, which costs a lot on some nodes.
   */
  protected setNow(p: AudioParam, value: number) {
    p.cancelScheduledValues(0);
    p.value = value;
  }
}
