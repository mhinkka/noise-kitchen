// Runs a module as several voices, one per channel of the polyphonic cables patched into it.
import type { AudioModuleClass, ModuleDef, ModuleState } from '../core/types';
import { AudioModule, type AudioHost } from './AudioModule';

/**
 * A polyphonic module: `n` copies (voices) of an ordinary module, side by side. Every input jack takes an
 * n-channel cable and hands channel i to voice i; every output jack merges the voices' outputs into an
 * n-channel cable. Knobs, patched jacks and the module clock reach every voice; a gate event goes to the
 * voice its channel names, or to all of them when it comes from a mono cable.
 *
 * The engine sees one module, so cables, meters and gates work as for any other. Panels see voice 1
 * (see Engine.get), whose state stands for all of them.
 */
export class PolyModule extends AudioModule {
  /** The voices, in channel order. */
  readonly voices: AudioModule[];
  private readonly ins = new Map<string, AudioNode>();
  private readonly outs = new Map<string, AudioNode>();
  private readonly patchedIns = new Set<string>();
  private readonly patchedOuts = new Set<string>();
  /** Which voices rest. */
  private readonly resting: boolean[];

  /**
   * Builds n voices of Voice and the splitters and mergers between them and the jacks.
   * @param def The module's definition: its jacks are the ones split and merged.
   */
  constructor(host: AudioHost, id: string, params: Record<string, number>, Voice: AudioModuleClass, def: ModuleDef, readonly n: number) {
    super(host, id, params);
    this.voices = Array.from({ length: n }, (_, i) => new Voice(PolyModule.voiceHost(host, i), id, params));
    for (const v of this.voices) v.joinVoices(this.voices[0]);
    this.resting = this.voices.map(() => false);
    const ctx = host.ctx;
    for (const { id: port } of def.inputs) {
      const { jack, split } = this.channelJack(n);
      this.voices.forEach((v, i) => { const to = v.inputNode(port); if (to) split.connect(to, i); });
      this.ins.set(port, jack);
    }
    for (const { id: port } of def.outputs) {
      const merge = this.own(new ChannelMergerNode(ctx, { numberOfInputs: n }));
      this.voices.forEach((v, i) => v.outputNode(port)?.connect(merge, 0, i));
      this.outs.set(port, merge);
    }
  }

  /** The host a voice sees: the engine's, except that its gate edges are labelled with its channel. */
  private static voiceHost(host: AudioHost, voice: number): AudioHost {
    return {
      get ctx() { return host.ctx; },
      get speakers() { return host.speakers; },
      get silentSink() { return host.silentSink; },
      get song() { return host.song; },
      resume: () => host.resume(),
      emitGate: (moduleId, port, on, t) => host.emitGate(moduleId, port, on, t, voice),
      emitSkipped: (moduleId, port, t) => host.emitSkipped(moduleId, port, t, voice),
      sourceVolts: (moduleId, port, _voice, t) => host.sourceVolts(moduleId, port, voice, t),
      notePlayed: (moduleId, pitch, vel, t) => host.notePlayed(moduleId, pitch, vel, t),
      wheelMoved: (moduleId, kind, value, t) => host.wheelMoved?.(moduleId, kind, value, t),
      stirred: moduleId => host.stirred(moduleId),
      track: work => host.track(work),
    };
  }

  // Every engine call goes to the voices; the wrapper itself has no knobs or gates of its own.

  init() { for (const v of this.voices) v.init(); }

  update(state: ModuleState) { for (const v of this.voices) v.update(state); }

  drive(k: string, v: number | undefined, at?: number) { for (const x of this.voices) x.drive(k, v, at); }

  samplesChanged(ids: ReadonlySet<string>) { for (const v of this.voices) v.samplesChanged(ids); }

  inputNode(port: string) { return this.ins.get(port); }

  outputNode(port: string) { return this.outs.get(port); }

  setPatched(port: string, on: boolean) {
    if (on) this.patchedIns.add(port); else this.patchedIns.delete(port);
    for (const v of this.voices) v.setPatched(port, on);
  }

  isPatched(port: string) { return this.patchedIns.has(port); }

  setOutputPatched(port: string, on: boolean) {
    if (on) this.patchedOuts.add(port); else this.patchedOuts.delete(port);
    for (const v of this.voices) v.setOutputPatched(port, on);
  }

  isOutputPatched(port: string) { return this.patchedOuts.has(port); }

  /** Sends the edge to the voice of its channel, or to every voice when it comes from a mono cable. */
  receiveGate(port: string, on: boolean, t: number, source = 'panel', voice?: number) {
    if (voice === undefined) for (const v of this.voices) v.receiveGate(port, on, t, source);
    else this.voices[voice % this.n].receiveGate(port, on, t, source, voice);
  }

  /** Likewise a gate that was left out. */
  receiveSkipped(port: string, t: number, voice?: number) {
    for (const v of voice === undefined ? this.voices : [this.voices[voice % this.n]]) v.receiveSkipped(port, t);
  }

  isGateInput(port: string) { return this.voices[0].isGateInput(port); }

  isGateOutput(port: string) { return this.voices[0].isGateOutput(port); }

  scanGates(now: number) { for (const v of this.voices) v.scanGates(now); }

  tick(now: number) { for (const v of this.voices) v.tick(now); }

  /** Stops computing a voice while nobody can hear it, or goes on with it (see VoiceRest). */
  restVoice(voice: number, on: boolean) {
    if (this.resting[voice] === on) return;
    this.resting[voice] = on;
    const v = this.voices[voice];
    for (const [port, merge] of this.outs) {
      const node = v.outputNode(port);
      if (on) node?.disconnect(merge); else node?.connect(merge, 0, voice);
    }
    v.rest(on);
  }

  /** Whether a voice rests now. */
  isResting(voice: number) { return this.resting[voice]; }

  /** Busy while any voice is, such as a SAMPLER recording a take. */
  busy() { return this.voices.some(v => v.busy()); }

  destroy() {
    for (const v of this.voices) v.destroy();
    super.destroy();
  }
}
