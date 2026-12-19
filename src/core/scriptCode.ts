// Scripted DSP: the code a user writes for a SCRIPT module or a module library, and the processor
// source it is wrapped in. The code is never run on the page: it is loaded into the AudioWorklet
// (see audio/ScriptedAudio.ts), whose scope has no access to the page, stored data or the network.
//
// A script is a JavaScript class expression:
//
//   class {
//     constructor(sampleRate) { this.phase = 0; }          // optional
//     process(ins, outs, knobs) { ... }                     // every block of 128 samples
//     reset() { ... }                                       // optional: clear internal state
//   }
//
// ins[i] and outs[i] are Float32Arrays, one per input and output jack in order, in volts (audio is
// ±5 V, pitch 1 V per octave, gates 0 or 10 V). knobs holds the knob values by id.

import type { ModType, Patch } from './types';

/** The longest script kept, in characters. */
export const MAX_SCRIPT = 64_000;
/** Outputs are clamped to ±this many volts, so a runaway script cannot blast the speakers. */
export const MAX_VOLTS = 12;

/** A script that does nothing yet, for a new SCRIPT module: it passes In 1 to Out 1, scaled by knob A. */
export const STARTER_SCRIPT = `class {
  // Runs once when the module starts.
  constructor(sampleRate) {
    this.sampleRate = sampleRate;
  }

  // Runs for every block of 128 samples.
  // ins[0..3] and outs[0..3] are the jacks, in volts; knobs.a … knobs.d are 0–1.
  process(ins, outs, knobs) {
    const input = ins[0], out = outs[0];
    for (let i = 0; i < out.length; i++) {
      out[i] = input[i] * knobs.a;
    }
  }
}`;

/**
 * The source of the worklet processor class that runs code: it builds the user's class, passes it
 * jacks and knobs, reports errors once through post(), cleans the outputs (no NaN, at most ±MAX_VOLTS)
 * and goes silent after an error. ins and outs: how many input and output jacks the module has.
 */
export function wrapScript(code: string, ins: number, outs: number): string {
  return `class {
  constructor(sampleRate) {
    this.p = {};
    this.u = null;
    this.dead = false;
    this.silent = new Float32Array(128);
    this.ins = new Array(${ins});
    this.outs = new Array(${outs});
    try {
      const User = (
${code}
);
      if (typeof User !== 'function') throw new Error('The code must be a class, such as class { process(ins, outs, knobs) { … } }');
      this.u = new User(sampleRate);
      if (typeof this.u.process !== 'function') throw new Error('The class has no process(ins, outs, knobs) method');
    } catch (e) { this.fail(e); }
  }
  fail(e) {
    this.dead = true;
    const msg = String(e && e.message || e);
    // post is set by the host right after construction, so an error there is reported on the first block
    if (this.post) this.post({ error: msg }); else this.pending = msg;
  }
  process(ins, outL, outR, more) {
    if (this.pending !== undefined && this.post) { this.post({ error: this.pending }); this.pending = undefined; }
    const outs = this.outs;
    outs[0] = outL;
    if (outs.length > 1) outs[1] = outR;
    for (let i = 2; i < outs.length; i++) outs[i] = more[i - 2];
    for (let i = 0; i < this.ins.length; i++) {
      const c = ins[i];
      if (c && c.length) this.ins[i] = c;
      else { if (this.silent.length !== outL.length) this.silent = new Float32Array(outL.length); this.ins[i] = this.silent; }
    }
    if (!this.dead) {
      try { this.u.process(this.ins, outs, this.p); }
      catch (e) { this.fail(e); }
    }
    for (let k = 0; k < outs.length; k++) {
      const o = outs[k];
      if (this.dead) { o.fill(0); continue; }
      for (let i = 0; i < o.length; i++) {
        const v = o[i];
        o[i] = v !== v ? 0 : v > ${MAX_VOLTS} ? ${MAX_VOLTS} : v < -${MAX_VOLTS} ? -${MAX_VOLTS} : v;
      }
    }
  }
  clear() {
    if (this.dead || !this.u || typeof this.u.reset !== 'function') return;
    try { this.u.reset(); } catch (e) { this.fail(e); }
  }
}`;
}

/**
 * The syntax error in code, or null if it reads as JavaScript (or cannot be checked here). The code is
 * only compiled, never run: a Function is made from it and thrown away.
 */
export function syntaxError(code: string): string | null {
  if (!code.trim()) return 'The code is empty.';
  try {
    new Function(`return (\n${code}\n);`);
    return null;
  } catch (e) {
    // A page that forbids compiling code (EvalError) leaves the check to the audio worklet
    return e instanceof SyntaxError ? e.message : null;
  }
}

/** A short, stable name for a processor running code, so the same code is only loaded once per audio context. */
export function scriptName(source: string): string {
  let h = 0x811c9dc5; // FNV-1a
  for (let i = 0; i < source.length; i++) { h ^= source.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return 'script-' + (h >>> 0).toString(36) + '-' + source.length.toString(36);
}

/** Whether a module type's sound is code: SCRIPT, and every module from a module library. */
export const isScripted = (type: ModType) => type === 'script' || type.startsWith('lib:');

/** Whether a patch plays any code: a scripted module, not bypassed, at any level of sub-patches. */
export function playsScripts(p: Patch): boolean {
  return p.modules.some(m => !m.bypass && (isScripted(m.type) || (!!m.sub && playsScripts(m.sub.patch))));
}

/** The patch with every scripted module bypassed, at every level of sub-patches. Returns p itself when there is none to bypass. */
export function bypassScripts(p: Patch): Patch {
  if (!playsScripts(p)) return p;
  return {
    ...p,
    modules: p.modules.map(m => (m.bypass ? m
      : isScripted(m.type) ? { ...m, bypass: true }
      : m.sub ? { ...m, sub: { ...m.sub, patch: bypassScripts(m.sub.patch) } } : m)),
  };
}
