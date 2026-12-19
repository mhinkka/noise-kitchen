// Audio for modules whose sound is user code: the SCRIPT module and modules from module libraries.
// The code is checked for syntax errors on the page (compiled, never run), then wrapped (see
// core/scriptCode.ts) and run in the AudioWorklet. Each input jack is one input channel of the
// processor, each output jack one output channel, and every knob is sent to it as a setting.
import { scriptName, syntaxError, wrapScript } from '../core/scriptCode';
import type { ModuleDef } from '../core/types';
import type { AudioHost } from './AudioModule';
import { DspModule } from './DspModule';

/** How the code of a scripted module is doing. */
export interface ScriptStatus {
  /** 'loading' until the processor runs; 'error' when the code failed, with the message in error. */
  state: 'loading' | 'running' | 'error';
  error?: string;
}

/** Runs code as a module with def's knobs and jacks. */
export class ScriptedAudio extends DspModule {
  private current: ScriptStatus = { state: 'loading' };
  private readonly listeners = new Set<(s: ScriptStatus) => void>();
  private readonly ins: number;
  private readonly outs: number;

  /**
   * Builds the jacks of def around the processor. code: the script to run, or null when a subclass
   * only knows it later and calls run() itself.
   */
  constructor(host: AudioHost, id: string, params: Record<string, number>, def: ModuleDef, code: string | null) {
    const ins = Math.max(1, def.inputs.length), outs = Math.max(1, def.outputs.length);
    super(host, id, params, null, '', ins, def.params.map(p => p.id), outs);
    this.ins = ins;
    this.outs = outs;
    def.inputs.forEach((p, i) => this.input(p.id).connect(this.dspIn, 0, i));
    def.outputs.forEach((p, i) => this.dspOut.connect(this.output(p.id, this.gain(1)), i));
    if (code !== null) this.run(code);
  }

  /** Starts running code, unless it has a syntax error, which becomes the status. Only the first call counts. */
  protected run(code: string) {
    const err = syntaxError(code);
    if (err) { this.setStatus({ state: 'error', error: err }); return; }
    const source = wrapScript(code, this.ins, this.outs);
    this.loadDsp({ source }, scriptName(source));
  }

  /** The status now. */
  get status() { return this.current; }

  /** Calls cb with the status now and whenever it changes. Returns a function that stops listening. */
  onStatus(cb: (s: ScriptStatus) => void) {
    this.listeners.add(cb);
    cb(this.current);
    return () => { this.listeners.delete(cb); };
  }

  /** Asks the code to clear its state (its reset() method). */
  reset() { this.clearDsp(); }

  protected onDspReady() { if (this.current.state === 'loading') this.setStatus({ state: 'running' }); }

  protected onDspMessage(msg: object) {
    const error = (msg as { error?: unknown }).error;
    if (typeof error === 'string') this.setStatus({ state: 'error', error: error.slice(0, 300) });
  }

  private setStatus(s: ScriptStatus) {
    this.current = s;
    this.listeners.forEach(l => l(s));
  }
}

/** An audio class running fixed code with def's jacks and knobs: how a module from a module library is played. */
export function scriptedClass(def: ModuleDef, code: string) {
  return class extends ScriptedAudio {
    constructor(host: AudioHost, id: string, params: Record<string, number>) { super(host, id, params, def, code); }
  };
}
