// SCRIPT: a module whose sound is code you write, with four knobs, four inputs and four outputs. The
// code is saved in the patch (ModuleState.code), runs in the audio worklet (see audio/ScriptedAudio.ts)
// and can be turned into a module of its own from the code editor (ui/scriptEditor.tsx).
import type { AudioHost } from '../audio/AudioModule';
import { ScriptedAudio } from '../audio/ScriptedAudio';
import { moduleColor } from '../core/moduleGroups';
import { param, pct, port } from '../core/params';
import { STARTER_SCRIPT } from '../core/scriptCode';
import type { ModuleDef, ModuleSpec, ModuleState } from '../core/types';

/** Number of each kind of jack. */
export const JACKS = 4;
/** The ids of the input jacks. */
export const IN_IDS = Array.from({ length: JACKS }, (_, i) => `in${i + 1}`);
/** The ids of the output jacks. */
export const OUT_IDS = Array.from({ length: JACKS }, (_, i) => `out${i + 1}`);

const def: ModuleDef = {
  type: 'script', name: 'SCRIPT', full: 'Code your own module', hp: 17, color: moduleColor('script'),
  params: ['a', 'b', 'c', 'd'].map(k => param(k, k.toUpperCase(), 0, 1, 0.5, { fmt: pct })),
  inputs: IN_IDS.map((id, i) => port(id, `In ${i + 1}`)),
  outputs: OUT_IDS.map((id, i) => port(id, `Out ${i + 1}`)),
};

/** Runs the module's code, which it only learns from the patch: on the first update. A new SCRIPT runs the starter script. */
class ScriptAudio extends ScriptedAudio {
  private started = false;
  constructor(host: AudioHost, id: string, params: Record<string, number>) { super(host, id, params, def, null); }
  update(state: ModuleState) {
    if (!this.started) { this.started = true; this.run(state.code ?? STARTER_SCRIPT); }
    super.update(state);
  }
}

const script: ModuleSpec = {
  def,
  doc: {
    purpose: 'Write your own module in JavaScript.',
    about: 'A module whose sound is code you write: a JavaScript class that fills its outputs from its inputs and knobs, sample by sample, in the browser\'s audio thread. Start from an example, change it and hear the result. The code is saved with the instrument, so it travels in saved files and share links. A script that works can become a module of its own in the Add module panel, ready to share as a module library file.',
    params: { a: 'Knob A: knobs.a in the code, 0 to 1.', b: 'Knob B: knobs.b in the code, 0 to 1.', c: 'Knob C: knobs.c in the code, 0 to 1.', d: 'Knob D: knobs.d in the code, 0 to 1.' },
    inputs: Object.fromEntries(IN_IDS.map((id, i) => [id, `ins[${i}] in the code: the voltage arriving here, sample by sample (silence when unpatched).`])),
    outputs: Object.fromEntries(OUT_IDS.map((id, i) => [id, `outs[${i}] in the code: what it writes here, in volts.`])),
    usage: [
      'Press Edit code…, pick an example from the list, then Run and close. Patch Out 1 to AUDIO, through a VCA for sounds.',
      'The code is a class with process(ins, outs, knobs), called for every block of 128 samples. Audio is about ±5 V, pitch 1 V per octave with 0 V at C4, and gates 0 or 10 V.',
      'If the code fails, the panel shows the error and the module goes silent until you run code that works.',
      'In the editor, Make it a module installs the code as a module of its own, or exports it as a file to share.',
    ],
    tips: [
      'The code cannot reach the page, your saved data or the network: it only sees its jacks and knobs. Outputs are limited to ±12 V.',
      'A script that loops forever stops the sound, and in some browsers the whole tab. The app notices, saves the rack with its scripts bypassed and asks you to open the app again, so you can fix the code.',
    ],
    extra: {
      edit: { label: 'Edit code…', text: 'Opens the code editor, with examples, a syntax check as you type and a short guide.' },
      reset: { label: 'Reset', text: 'Calls the code\'s reset() method, to clear its state.' },
    },
  },
  audio: ScriptAudio,
};

export default script;
