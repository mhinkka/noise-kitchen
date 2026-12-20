// Built-in instruments, Keys & plucks: keys and plucked sounds.
import { build } from '../presetKit';
import { KEYS, OUT, SCOPE, midiKeys, MIX0 } from './parts';
import type { Preset } from './index';

/** The built-in instruments in the category Keys & plucks. */
export const KEYS_PLUCKS: Preset[] = [
  {
    name: 'Plucked string', category: 'Keys & plucks',
    desc: 'Harp-like pluck: a bright saw that the envelope closes quickly, with no sustain and a short echo.',
    patch: build(
      [KEYS, ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 180, res: 0.3, cv: 0.7 }], ['env', 'adsr', { a: 0.001, d: 0.7, s: 0, r: 0.7 }],
        ['vca', 'vca'], ['dly', 'delay', { time: 0.3, fb: 0.3, mix: 0.25 }], OUT, SCOPE],
      `keys.voct>vco.voct vco.saw>vcf.in vcf.lpf>vca.in vca.out>dly.in dly.out>out.l keys.gate>env.gate
       env.env>vca.cv env.env>vcf.cutoff vca.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Drawbar organ', category: 'Keys & plucks',
    desc: 'Three sine oscillators at the fundamental, octave and twelfth with a touch of square, gated on and off like an organ.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { freq: 12 }], ['vco3', 'vco', { freq: 19.02 }],
        ['mix', 'mix', { l1: 0.8, l2: 0.12, l3: 0.55, l4: 0.35, master: 0.7 }], ['env', 'adsr', { a: 0.005, d: 0.05, s: 1, r: 0.06 }],
        ['vca', 'vca'], ['dly', 'delay', { time: 0.12, fb: 0.15, mix: 0.12 }], OUT, SCOPE],
      `keys.voct>vco1.voct keys.voct>vco2.voct keys.voct>vco3.voct vco1.sin>mix.i1 vco1.sqr>mix.i2 vco2.sin>mix.i3 vco3.sin>mix.i4
       mix.out>vca.in vca.out>dly.in dly.out>out.l keys.gate>env.gate env.env>vca.cv vca.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Electric bell', category: 'Keys & plucks',
    desc: 'FM tone: a sine modulator at a 3.5 ratio bends a sine carrier into a metallic bell that rings out.',
    patch: build(
      [KEYS, ['mod', 'vco', { freq: 21.69 }], ['car', 'vco', { fm: 0.3 }], ['env', 'adsr', { a: 0.002, d: 2, s: 0, r: 1.5 }],
        ['vca', 'vca'], ['dly', 'delay', { time: 0.45, fb: 0.35, mix: 0.25 }], OUT, SCOPE],
      `keys.voct>mod.voct keys.voct>car.voct mod.sin>car.fm car.sin>vca.in vca.out>dly.in dly.out>out.l
       keys.gate>env.gate env.env>vca.cv vca.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Macro pluck', category: 'Keys & plucks',
    desc: 'MACRO\'s String model: every key plucks a string, with a little stiffness for a metallic edge and a stereo echo from the two outputs.\n\n' +
      '**Try:** turn **Morph** to set how long it rings.',
    patch: build(
      [KEYS, ['osc', 'macro', { model: 11, harm: 0.15, timbre: 0.55, morph: 0.75 }],
        ['dlyl', 'delay', { time: 0.28, fb: 0.35, mix: 0.3 }], ['dlyr', 'delay', { time: 0.42, fb: 0.35, mix: 0.3 }], OUT, SCOPE],
      `keys.voct>osc.voct keys.gate>osc.trig osc.out>dlyl.in osc.aux>dlyr.in dlyl.out>out.l dlyr.out>out.r osc.out>scope.ch1`),
  },
  {
    name: 'Ring bell', category: 'Keys & plucks',
    desc: 'Two sine waves multiplied: RING outputs only their sum and difference frequencies, which do not fit the harmonic series, so a plain pair of sines becomes a clangorous bell.\n\n' +
      'Both oscillators follow the keyboard; an ADSR with a long decay strikes it.\n\n' +
      '**Try:** turn VCO 2 **Freq** for other metals.',
    patch: build(
      [KEYS, ['car', 'vco'], ['mod', 'vco', { freq: 7.37 }], ['ring', 'ring'],
        ['env', 'adsr', { a: 0.002, d: 1.8, s: 0, r: 1.5 }], ['vca', 'vca'],
        ['plate', 'plate', { dry: 0.75, wet: 0.4, size: 0.6, decay: 0.6 }], OUT, SCOPE],
      `keys.voct>car.voct keys.voct>mod.voct car.sin>ring.a mod.sin>ring.b ring.out>vca.in keys.gate>env.gate env.env>vca.cv
       vca.out>plate.l plate.l>out.l plate.r>out.r ring.out>scope.ch1 mod.sin>scope.ch2`),
  },
  {
    name: 'Tremolo keys', category: 'Keys & plucks',
    desc: 'RING as a VCA for a slow wave: an LFO at B with Mix at 50% makes the volume of an electric-piano-like voice pulse up and down, a classic tremolo.\n\n' +
      '**Try:**\n- Turn **Mix** for a deeper effect.\n- Turn the LFO **Rate** for its speed.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { freq: 12 }], ['mix', 'mix', { ...MIX0, l1: 0.7, l2: 0.25 }],
        ['vcf', 'vcf', { cutoff: 1500, res: 0.1, cv: 0.3 }], ['env', 'adsr', { a: 0.003, d: 1.2, s: 0.4, r: 0.5 }], ['vca', 'vca'],
        ['lfo', 'lfo', { rate: 5, amp: 1 }], ['ring', 'ring', { mix: 0.5 }], ['dly', 'delay', { time: 0.3, fb: 0.2, mix: 0.15 }], OUT, SCOPE],
      `keys.voct>vco1.voct keys.voct>vco2.voct vco1.tri>mix.i1 vco2.sin>mix.i2 mix.out>vcf.in vcf.lpf>vca.in keys.gate>env.gate
       env.env>vca.cv env.env>vcf.cutoff vca.out>ring.a lfo.sin>ring.b ring.out>dly.in dly.out>out.l ring.out>scope.ch1 lfo.sin>scope.ch2`),
  },
  {
    name: 'Sampled piano', category: 'Keys & plucks',
    desc: 'The built-in piano sample played across the keyboard by V/Oct, with a gentle release and a little room echo.',
    patch: build(
      [KEYS, ['smp', 'sampler', { rel: 0.35, level: 0.85 }, 'builtin:piano'], ['dly', 'delay', { time: 0.22, fb: 0.2, mix: 0.14 }], OUT, SCOPE],
      `keys.voct>smp.voct keys.gate>smp.gate smp.out>dly.in dly.out>out.l smp.out>scope.ch1`),
  },
  {
    name: 'Rise-fall pluck', category: 'Keys & plucks',
    desc: 'FUNC as an envelope.\n\n' +
      'Each key triggers channel 1, which rises in 2 ms and falls in 0.6 s on an exponential curve. That one shape opens both the VCA and the filter.\n\n' +
      '**Try:**\n- Turn **Rise** for a softer attack.\n- Turn **Fall** for the length of the note.\n- Turn **Curve** from Log to Exp to hear the shape change.',
    patch: build(
      [KEYS, ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 200, res: 0.35, cv: 0.6 }], ['func', 'func', { rise1: 0.002, fall1: 0.6, curve1: 0.7 }],
        ['vca', 'vca', { level: 0.8 }], ['dly', 'delay', { time: 0.3, fb: 0.3, mix: 0.2 }], OUT, SCOPE],
      `keys.voct>vco.voct vco.saw>vcf.in vcf.lpf>vca.in vca.out>dly.in dly.out>out.l keys.gate>func.trig1
       func.out1>vca.cv func.out1>vcf.cutoff vca.out>scope.ch1 func.out1>scope.ch2`),
  },
  {
    name: 'West coast pluck', category: 'Keys & plucks',
    desc: 'West-coast style: a plain triangle goes through FOLD, and the envelope drives both the amount of folding and the VCA. Each note starts bright and metallic and softens as it dies away, without any filter.\n\n' +
      '**Try:**\n- Turn FOLD\'s **Fold** and **CV** amount.\n- Try **Bias** for a reedier tone.',
    patch: build(
      [KEYS, ['vco', 'vco'], ['fold', 'fold', { fold: 0.1, cvamt: 0.6 }], ['env', 'adsr', { a: 0.002, d: 0.6, s: 0.1, r: 0.5 }], ['vca', 'vca', { level: 0.8 }],
        ['dly', 'delay', { time: 0.33, fb: 0.3, mix: 0.2 }], OUT, SCOPE],
      `keys.voct>vco.voct vco.tri>fold.in env.env>fold.cv fold.out>vca.in env.env>vca.cv keys.gate>env.gate
       vca.out>dly.in dly.out>out.l vca.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Phaser keys', category: 'Keys & plucks',
    desc: 'An FM electric-piano-like tone from MACRO, swirling through CHORUS in Phaser mode, the classic sound of 1970s keyboards.\n\n' +
      '**Play:** play chords and slow phrases.',
    patch: build(
      [KEYS, ['ep', 'macro', { model: 2, harm: 0.15, timbre: 0.3, morph: 0, decay: 0.7, color: 0.4 }],
        ['chorus', 'chorus', { mode: 2, rate: 0.3, depth: 0.7, fb: 0.5, mix: 0.5 }], OUT, SCOPE],
      `keys.voct>ep.voct keys.gate>ep.trig ep.out>chorus.l chorus.outl>out.l chorus.outr>out.r chorus.outl>scope.ch1`),
  },
  {
    name: 'MIDI poly keys', category: 'Keys & plucks',
    desc: 'Play chords from a MIDI keyboard. Needs a MIDI keyboard and a browser with Web MIDI, such as Chrome, Edge or Firefox.\n\n' +
      'MIDI-CV is in Poly mode and gives each held note its own voice: a saw VCO and a plucky ADSR on a VCA. The four are mixed, filtered and widened by CHORUS.\n\n' +
      '**Play:** the **mod wheel** opens the filter (MIDI-CV Mod into VCF Cut) and **pitch bend** bends every voice.',
    patch: build(
      [['midi', 'midicv', { poly: 1 }], ...midiKeys.mods, ['mix', 'mix', { l1: 0.55, l2: 0.55, l3: 0.55, l4: 0.55, master: 0.36 }],
        ['vcf', 'vcf', { cutoff: 1400, res: 0.2, cv: 0.5 }], ['chorus', 'chorus', { mix: 0.45 }], ['plate', 'plate', { dry: 0.9, wet: 0.35 }], OUT, SCOPE],
      `${midiKeys.wires} midi.mod>vcf.cutoff mix.out>vcf.in vcf.lpf>chorus.l chorus.outl>plate.l chorus.outr>plate.r plate.l>out.l plate.r>out.r
       mix.out>scope.ch1 midi.mod>scope.ch2`),
  },
  {
    name: 'Lute keys', category: 'Keys & plucks',
    desc: 'A plucked keyboard with four voices on poly cables, somewhere between a harpsichord and a lute.\n\n' +
      '**Try:**\n- turn **Cutoff** up for a brighter sound\n- turn **D** on ADSR for shorter or longer notes',
    patch: build(
      [KEYS, ['vco', 'vco', { pw: 0.25 }], ['vcf', 'vcf', { cutoff: 700, res: 0.15, cv: 0.45 }], ['env', 'adsr', { a: 0.002, d: 1.6, s: 0.08, r: 0.45 }],
        ['vca', 'vca', { level: 0.6 }], ['chorus', 'chorus', { mix: 0.25 }], ['plate', 'plate', { dry: 0.9, wet: 0.35, size: 0.6, decay: 0.55 }], OUT, SCOPE],
      `keys.pv>vco.voct keys.pg>env.gate vco.tri>vcf.in vco.sqr>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff
       vca.out>chorus.l chorus.outl>plate.l chorus.outr>plate.r plate.l>out.l plate.r>out.r keys.pv>scope.ch1 vca.out>scope.ch2`),
  },
  {
    name: 'House stabs', category: 'Keys & plucks',
    desc: 'Short chords with an echo: four voices on poly cables, closed quickly by the filter.\n\n' +
      '**Try:**\n- turn **D** on ADSR up for longer chords\n- set **Time** on DELAY to your tempo: it is a dotted eighth note at 124 bpm',
    patch: build(
      [KEYS, ['vco', 'vco', { pw: 0.4 }], ['vcf', 'vcf', { cutoff: 600, res: 0.25, cv: 0.45 }], ['env', 'adsr', { a: 0.002, d: 0.22, s: 0.1, r: 0.18 }],
        ['vca', 'vca', { level: 0.5 }], ['dly', 'delay', { time: 0.363, fb: 0.35, mix: 0.25 }], ['plate', 'plate', { dry: 1, wet: 0.25, size: 0.6 }], OUT, SCOPE],
      `keys.pv>vco.voct keys.pg>env.gate vco.saw>vcf.in vco.sqr>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff
       vca.out>dly.in dly.out>plate.l plate.l>out.l plate.r>out.r keys.pv>scope.ch1 vca.out>scope.ch2`),
  },
];
