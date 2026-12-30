// Presets built around SCRIPT, the module you program yourself: one where the script is the sound
// source, a morphing oscillator, and one where it shapes the sound, a multimode filter. Both use
// several of SCRIPT's inputs and outputs and all four of its knobs.
import type { Patch } from '../core/types';
import type { Preset } from './index';
import { build, type M } from '../presetKit';
import { MORPH_OSC, MULTI_FILTER } from '../scriptExamples';

const OUT: M = ['out', 'audio'];
const SCOPE: M = ['scope', 'scope'];

/** Puts code into the SCRIPT module mid of p. */
function withCode(p: Patch, mid: string, code: string): Patch {
  return { ...p, modules: p.modules.map(m => (m.id === mid ? { ...m, code } : m)) };
}

/**
 * Script oscillator: KEYS plays the morphing oscillator. A slow LFO sweeps its shape through In 3 and a
 * gentle vibrato comes in on In 2. Its morphing wave (Out 1) and sub-octave square (Out 2) are mixed and
 * run through a filter and an envelope; the scope shows the morphing wave against the sub.
 */
function scriptOscillator(): Patch {
  const p = build(
    [['keys', 'keys'], ['osc', 'script', { a: 0.5, b: 0.35, c: 0.45, d: 0.03 }],
      ['shape', 'lfo', { rate: 0.15, amp: 0.6 }], ['vib', 'lfo', { rate: 5.5, amp: 1 }],
      ['mix', 'mix', { l1: 0.8, l2: 0.45, l3: 0, l4: 0, master: 0.8 }],
      ['vcf', 'vcf', { cutoff: 1800, res: 0.25, cv: 0.3 }], ['env', 'adsr', { a: 0.01, d: 0.4, s: 0.7, r: 0.6 }], ['vca', 'vca'],
      OUT, SCOPE],
    `keys.voct>osc.in1 vib.sin>osc.in2 shape.tri>osc.in3
     osc.out1>mix.i1 osc.out2>mix.i2 osc.out3>mix.i3 osc.out4>mix.i4
     mix.out>vcf.in keys.gate>env.gate env.env>vcf.cutoff vcf.lpf>vca.in env.env>vca.cv
     vca.out>out.l vca.out>out.r osc.out1>scope.ch1 osc.out2>scope.ch2`);
  return withCode(p, 'osc', MORPH_OSC);
}

/**
 * Script filter: SEQ plays a saw and a detuned square from VCO into the scripted state-variable filter
 * (In 1 and In 4). The envelope sweeps its cutoff through In 2 and a slow LFO rocks its resonance through
 * In 3. All four filter outputs go to MIX: low-pass and band-pass are up, high-pass and notch are ready
 * to fade in.
 */
function scriptFilter(): Patch {
  const p = build(
    [['seq', 'seq', { bpm: 116, len: 0.55, p0: 0, p1: 0, p2: 12, p3: 0, p4: 10, p5: 0, p6: 7, p7: 3 }],
      ['vco', 'vco', { freq: -24 }], ['vco2', 'vco', { freq: -12, fine: 0.08 }],
      ['flt', 'script', { a: 0.32, b: 0.6, c: 0.35, d: 0.45 }],
      ['env', 'adsr', { a: 0.003, d: 0.22, s: 0.15, r: 0.15 }], ['wob', 'lfo', { rate: 0.2, amp: 0.25 }],
      ['mix', 'mix', { l1: 0.8, l2: 0.4, l3: 0, l4: 0, master: 0.8 }], ['vca', 'vca'], OUT, SCOPE],
    `seq.voct>vco.voct seq.voct>vco2.voct vco.saw>flt.in1 vco2.sqr>flt.in4
     seq.gate>env.gate env.env>flt.in2 wob.sin>flt.in3
     flt.out1>mix.i1 flt.out2>mix.i2 flt.out3>mix.i3 flt.out4>mix.i4
     mix.out>vca.in env.env>vca.cv vca.out>out.l vca.out>out.r
     flt.out1>scope.ch1 env.env>scope.ch2`);
  return withCode(p, 'flt', MULTI_FILTER);
}

/** The SCRIPT presets, in the order the Instrument menu lists them. */
export const SCRIPT_PRESETS: Preset[] = [
  {
    name: 'Script oscillator', category: 'Leads',
    desc: 'A sound source written in code: SCRIPT runs a morphing oscillator.\n\n' +
      'Knob A tunes it, B morphs the wave from sine through triangle and saw to square (a slow LFO on In 3 keeps sweeping it), C detunes a second copy for a thicker sound, D sets the vibrato from the LFO on In 2. Its four outputs are the morphing wave, a square an octave below, a sine and a square: MIX has the first two up.\n\n' +
      '**Play:** play KEYS.\n\n' +
      '**Try:**\n- Raise MIX channels **3** and **4** to add the others.\n- Click **Edit code…** on SCRIPT to read or change how it works.',
    patch: scriptOscillator(),
  },
  {
    name: 'Script filter', category: 'Bass',
    desc: 'A filter written in code: SCRIPT runs a resonant state-variable filter with four outputs at once.\n\n' +
      'VCO\'s saw goes into In 1 and a second VCO\'s square into In 4. Knob A sets the cutoff, B the resonance, C drives the input into soft distortion, D sets how far the envelope on In 2 opens the filter; an LFO on In 3 rocks the resonance. MIX holds the low-pass (1), band-pass (2), high-pass (3) and notch (4) outputs.\n\n' +
      '**Play:** press **Run** on SEQ-8.\n\n' +
      '**Try:**\n- On MIX, raise **3** or **4** and lower **1** to hear the other filter types.\n- Click **Edit code…** on SCRIPT to read or change the filter.',
    patch: scriptFilter(),
  },
];
