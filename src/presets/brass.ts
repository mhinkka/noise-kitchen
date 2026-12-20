// Built-in instruments, Brass & wind: brass and wind instruments.
import { build } from '../presetKit';
import { KEYS, OUT, SCOPE, MIX0, touch } from './parts';
import type { Preset } from './index';

/** The built-in instruments in the category Brass & wind. */
export const BRASS: Preset[] = [
  {
    name: 'Brass section', category: 'Brass & wind', gm: 62,
    desc: 'Two detuned saws with a slow filter swell on each note and gentle vibrato from the LFO. It plays chords, and harder notes are louder.',
    patch: build(
      [KEYS, ['vco1', 'vco', { freq: -12, fm: 0.05 }], ['vco2', 'vco', { freq: -12, fine: 0.08, fm: 0.05 }], ['lfo', 'lfo', { rate: 5.5, amp: 0.05 }],
        ['vcf', 'vcf', { cutoff: 350, res: 0.12, cv: 0.55 }],
        ['env', 'adsr', { a: 0.07, d: 0.5, s: 0.7, r: 0.22 }], ['vca', 'vca'], touch(0.38), ['dly', 'delay', { time: 0.28, fb: 0.2, mix: 0.15 }], OUT, SCOPE],
      `keys.pv>vco1.voct keys.pv>vco2.voct lfo.sin>vco1.fm lfo.sin>vco2.fm vco1.saw>vcf.in vco2.saw>vcf.in vcf.lpf>vca.in
       vca.out>vel.in keys.pvel>vel.cv vel.out>dly.in dly.out>out.l keys.pg>env.gate env.env>vca.cv env.env>vcf.cutoff vel.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Flute', category: 'Brass & wind', gm: 74,
    desc: 'A soft triangle an octave up with a little breath noise, a gentle attack and delayed vibrato feel.',
    patch: build(
      [KEYS, ['vco', 'vco', { freq: 12, fm: 0.06 }], ['lfo', 'lfo', { rate: 5.2, amp: 0.08 }], ['noise', 'noise', { level: 0.5 }],
        ['mix', 'mix', { ...MIX0, l1: 0.8, l2: 0.06 }], ['vcf', 'vcf', { cutoff: 2600, res: 0.05, cv: 0.15 }],
        ['env', 'adsr', { a: 0.09, d: 0.2, s: 0.8, r: 0.18 }], ['vca', 'vca'], touch(), ['dly', 'delay', { time: 0.32, fb: 0.25, mix: 0.2 }], OUT, SCOPE],
      `keys.voct>vco.voct lfo.sin>vco.fm vco.tri>mix.i1 noise.pink>mix.i2 mix.out>vcf.in vcf.lpf>vca.in vca.out>vel.in keys.vel>vel.cv vel.out>dly.in dly.out>out.l
       keys.gate>env.gate env.env>vca.cv env.env>vcf.cutoff vca.out>scope.ch1 env.env>scope.ch2`),
  },
];
