// Built-in instruments, Getting started: first steps: the smallest instruments, for learning how patching works.
import { tutorialPatch } from '../core/patch';
import { build } from '../presetKit';
import { KEYS, OUT, SCOPE } from './parts';
import type { Preset } from './index';

/** The built-in instruments in the category Getting started. */
export const GETTING_STARTED: Preset[] = [
  {
    name: 'Basic voice', category: 'Getting started',
    desc: 'The five-step tutorial patch: saw, low-pass filter swept by the envelope, VCA.',
    patch: tutorialPatch(true),
  },
  {
    name: 'First notes', category: 'Getting started',
    desc: 'The smallest playable instrument: KEYS sets the VCO pitch, and its Gate opens the VCA while a key is held.\n\n' +
      '**Play:** use your computer keyboard (A to \', sharps on W E T Y U O P).\n\n' +
      '**Try:** moving the VCO\'s cable from **Saw** to **Sin**, **Tri** or **Sqr** to hear the other waveforms.',
    patch: build(
      [KEYS, ['vco', 'vco'], ['vca', 'vca', { level: 0.8 }], OUT, SCOPE],
      `keys.voct>vco.voct keys.gate>vca.cv vco.saw>vca.in vca.out>out.l vca.out>scope.ch1`),
  },
  {
    name: 'First sequence', category: 'Getting started',
    desc: 'A voice that plays itself: each step of SEQ-8 sends a pitch to the VCO and a gate to the ADSR, whose envelope shapes the VCA.\n\n' +
      '**Play:** press **Run** on SEQ-8.\n\n' +
      '**Try:**\n- Turn the step knobs to write a melody.\n- Switch step gates off for rests.\n- Turn ADSR **Decay** and **Sustain** to go from plucky to smooth.',
    patch: build(
      [['seq', 'seq', { bpm: 110, len: 0.4 }], ['vco', 'vco'], ['env', 'adsr', { a: 0.005, d: 0.25, s: 0.3, r: 0.2 }], ['vca', 'vca', { level: 1 }], OUT, SCOPE],
      `seq.voct>vco.voct seq.gate>env.gate vco.tri>vca.in env.env>vca.cv vca.out>out.l vca.out>scope.ch1 env.env>scope.ch2`),
  },
];
