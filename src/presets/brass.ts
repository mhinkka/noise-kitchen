// Built-in instruments, Brass & wind: brass and wind instruments.
import { build } from '../presetKit';
import { KEYS, OUT, SCOPE, MIX0 } from './parts';
import type { Preset } from './index';

/** The built-in instruments in the category Brass & wind. */
export const BRASS: Preset[] = [
  {
    name: 'Brass section', category: 'Brass & wind',
    desc: 'Two detuned saws with a slow filter swell on each note and gentle vibrato from the LFO.',
    patch: build(
      [KEYS, ['vco1', 'vco', { freq: -12, fm: 0.05 }], ['vco2', 'vco', { freq: -12, fine: 0.08, fm: 0.05 }], ['lfo', 'lfo', { rate: 5.5, amp: 0.05 }],
        ['mix', 'mix', { ...MIX0, l1: 0.7, l2: 0.7 }], ['vcf', 'vcf', { cutoff: 350, res: 0.12, cv: 0.55 }],
        ['env', 'adsr', { a: 0.07, d: 0.5, s: 0.7, r: 0.22 }], ['vca', 'vca'], ['dly', 'delay', { time: 0.28, fb: 0.2, mix: 0.15 }], OUT, SCOPE],
      `keys.voct>vco1.voct keys.voct>vco2.voct lfo.sin>vco1.fm lfo.sin>vco2.fm vco1.saw>mix.i1 vco2.saw>mix.i2 mix.out>vcf.in
       vcf.lpf>vca.in vca.out>dly.in dly.out>out.l keys.gate>env.gate env.env>vca.cv env.env>vcf.cutoff vca.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Flute', category: 'Brass & wind',
    desc: 'A soft triangle an octave up with a little breath noise, a gentle attack and delayed vibrato feel.',
    patch: build(
      [KEYS, ['vco', 'vco', { freq: 12, fm: 0.06 }], ['lfo', 'lfo', { rate: 5.2, amp: 0.08 }], ['noise', 'noise', { level: 0.5 }],
        ['mix', 'mix', { ...MIX0, l1: 0.8, l2: 0.06 }], ['vcf', 'vcf', { cutoff: 2600, res: 0.05, cv: 0.15 }],
        ['env', 'adsr', { a: 0.09, d: 0.2, s: 0.8, r: 0.18 }], ['vca', 'vca'], ['dly', 'delay', { time: 0.32, fb: 0.25, mix: 0.2 }], OUT, SCOPE],
      `keys.voct>vco.voct lfo.sin>vco.fm vco.tri>mix.i1 noise.pink>mix.i2 mix.out>vcf.in vcf.lpf>vca.in vca.out>dly.in dly.out>out.l
       keys.gate>env.gate env.env>vca.cv env.env>vcf.cutoff vca.out>scope.ch1 env.env>scope.ch2`),
  },
];
