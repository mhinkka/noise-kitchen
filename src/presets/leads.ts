// Built-in instruments, Leads: lead voices.
import { build } from '../presetKit';
import { KEYS, OUT, SCOPE, MIX0, touch } from './parts';
import type { Preset } from './index';

/** The built-in instruments in the category Leads. */
export const LEADS: Preset[] = [
  {
    name: 'Trance gate', category: 'Leads',
    desc: 'Chord-like detuned saws that pulse in sixteenths while you hold a key.\n\n' +
      'LFO Sqr gates the pulse envelope, which opens the filter and a first VCA. A second envelope from KEYS lets the pulses through only while a key is down.\n\n' +
      '**Play:** hold a key.\n\n' +
      '**Try:** turn LFO **Rate** to change the speed.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { fine: 0.12 }], ['vco3', 'vco', { freq: 7 }], ['mix', 'mix', { ...MIX0, l1: 0.55, l2: 0.55, l3: 0.4 }],
        ['vcf', 'vcf', { cutoff: 500, res: 0.35, cv: 0.45 }], ['lfo', 'lfo', { rate: 6, amp: 1 }],
        ['pulse', 'adsr', { a: 0.002, d: 0.1, s: 0.15, r: 0.04 }], ['hold', 'adsr', { a: 0.01, d: 0.1, s: 1, r: 0.35 }],
        ['vca1', 'vca'], ['vca2', 'vca'], ['dly', 'delay', { time: 0.333, fb: 0.35, mix: 0.25 }], OUT, SCOPE],
      `keys.voct>vco1.voct keys.voct>vco2.voct keys.voct>vco3.voct vco1.saw>mix.i1 vco2.saw>mix.i2 vco3.saw>mix.i3 mix.out>vcf.in
       vcf.lpf>vca1.in vca1.out>vca2.in vca2.out>dly.in dly.out>out.l
       lfo.sqr>pulse.gate pulse.env>vca1.cv pulse.env>vcf.cutoff keys.gate>hold.gate hold.env>vca2.cv
       vca2.out>scope.ch1 pulse.env>scope.ch2`),
  },
  {
    name: 'Vowel lead', category: 'Leads', gm: 86,
    desc: 'MACRO\'s Vowel model sings through A-E-I-O-U as an LFO sweeps Timbre, shaped by an ADSR and echoed.\n\n' +
      '**Try:** turn **Harmonics** for a smaller or larger voice.',
    patch: build(
      [KEYS, ['osc', 'macro', { model: 7, harm: 0.45, timbre: 0.5, morph: 0.1, tcv: 0.9 }], ['lfo', 'lfo', { rate: 0.6, amp: 0.8 }],
        ['env', 'adsr', { a: 0.04, d: 0.3, s: 0.85, r: 0.35 }], ['vca', 'vca'], touch(0.35), ['dly', 'delay', { time: 0.36, fb: 0.3, mix: 0.25 }], OUT, SCOPE],
      `keys.voct>osc.voct lfo.tri>osc.timbre osc.out>vca.in keys.gate>env.gate env.env>vca.cv vca.out>vel.in keys.vel>vel.cv vel.out>dly.in dly.out>out.l
       vca.out>scope.ch1 lfo.tri>scope.ch2`),
  },
  {
    name: 'Quantized LFO melody', category: 'Leads',
    desc: 'Two slow LFOs at different rates are mixed into QUANT, which keeps to the chords of the song, or to C minor pentatonic while the song has none, so their wandering voltage becomes a melody that always stays in key and takes a long time to repeat.\n\n' +
      'A fast LFO square gates the ADSR.\n\n' +
      '**Try:**\n- Change the scale on QUANT.\n- Turn QUANT\'s **Offset**.',
    patch: build(
      [['lfo1', 'lfo', { rate: 0.13, amp: 0.3 }], ['lfo2', 'lfo', { rate: 0.31, amp: 0.15 }], ['clock', 'lfo', { rate: 5, amp: 1 }],
        ['mix', 'mix', { ...MIX0, l1: 1, l2: 1, master: 1 }],
        ['quant', 'quant', { song: 1, n1: 0, n2: 0, n4: 0, n6: 0, n8: 0, n9: 0, n11: 0 }],
        ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 900, res: 0.25, cv: 0.3 }], ['env', 'adsr', { a: 0.003, d: 0.16, s: 0.2, r: 0.15 }], ['vca', 'vca'],
        ['plate', 'plate', { dry: 0.6, wet: 0.4, size: 0.55, decay: 0.55 }], OUT, SCOPE],
      `lfo1.tri>mix.i1 lfo2.sin>mix.i2 mix.out>quant.in quant.out>vco.voct vco.saw>vcf.in vcf.lpf>vca.in vca.out>plate.l
       plate.l>out.l plate.r>out.r clock.sqr>env.gate env.env>vca.cv env.env>vcf.cutoff mix.out>scope.ch1 quant.out>scope.ch2`),
  },
  {
    name: 'Unison trio', category: 'Leads', gm: 82,
    desc: 'MULT spreads the keyboard to three oscillators for a thick unison lead.\n\n' +
      'KEYS V/Oct goes into MULT In A, and A1, A2 and A3 play three VCOs, one an octave down and two slightly detuned against each other. KEYS Gate goes into In B, and B1 and B2 trigger the amplitude and filter envelopes. Since each copy is exact, the three VCOs stay in tune however you play.\n\n' +
      '**Try:** move a VCO’s cable to A4 and turn its **Freq** to a fifth (+7) for a chord on every key.',
    patch: build(
      [KEYS, ['mult', 'mult'],
        ['vco1', 'vco', { freq: 0, fine: 0.08 }], ['vco2', 'vco', { freq: 0, fine: -0.08 }], ['vco3', 'vco', { freq: -12, pw: 0.35 }],
        ['mix', 'mix', { l1: 0.7, l2: 0.7, l3: 0.6, l4: 0, master: 0.7 }],
        ['vcf', 'vcf', { cutoff: 600, res: 0.35, cv: 0.45 }],
        ['fenv', 'adsr', { a: 0.005, d: 0.4, s: 0.3, r: 0.4 }], ['env', 'adsr', { a: 0.01, d: 0.3, s: 0.75, r: 0.35 }], ['vca', 'vca', { level: 0.8 }], touch(0.75),
        ['dly', 'delay', { time: 0.32, fb: 0.3, mix: 0.2 }], OUT, SCOPE],
      `keys.voct>mult.ina keys.gate>mult.inb mult.a1>vco1.voct mult.a2>vco2.voct mult.a3>vco3.voct mult.b1>env.gate mult.b2>fenv.gate
       vco1.saw>mix.i1 vco2.saw>mix.i2 vco3.sqr>mix.i3 mix.out>vcf.in fenv.env>vcf.cutoff vcf.lpf>vca.in env.env>vca.cv
       vca.out>vel.in keys.vel>vel.cv vel.out>dly.in dly.out>out.l vel.out>scope.ch1 fenv.env>scope.ch2`),
  },
  {
    name: 'Taking turns', category: 'Leads',
    desc: 'SWITCH in Toggle mode swaps between two sounds on every key you press.\n\n' +
      'KEYS Gate goes into SWITCH Sel, so the first note plays VCO 1’s saw (side A), the next VCO 2’s square an octave up (side B), and so on. Both VCOs follow KEYS V/Oct, and the chosen one goes on through the filter and delay.\n\n' +
      '**Play:** play a melody.\n\n' +
      '**Try:**\n- Press the **A/B** button to change which sound starts.\n- Switch **Toggle** off: then B plays only while a key is held.',
    patch: build(
      [KEYS, ['vco1', 'vco', { freq: 0, fine: 0.05 }], ['vco2', 'vco', { freq: 12, pw: 0.3 }],
        ['switch', 'switch', { tgl: 1 }],
        ['vcf', 'vcf', { cutoff: 900, res: 0.3, cv: 0.4 }], ['env', 'adsr', { a: 0.004, d: 0.35, s: 0.5, r: 0.3 }], ['vca', 'vca', { level: 0.75 }],
        ['dly', 'delay', { time: 0.3, fb: 0.35, mix: 0.25 }], OUT, SCOPE],
      `keys.voct>vco1.voct keys.voct>vco2.voct keys.gate>switch.sel keys.gate>env.gate
       vco1.saw>switch.a vco2.sqr>switch.b switch.out>vcf.in env.env>vcf.cutoff vcf.lpf>vca.in env.env>vca.cv
       vca.out>dly.in dly.out>out.l vco1.saw>scope.ch1 switch.out>scope.ch2`),
  },
  {
    name: 'Sync lead', category: 'Leads',
    desc: 'The tearing hard-sync lead.\n\n' +
      'Two VCOs follow KEYS: the low one (Master) is never heard, it only restarts the other through its Sync input on every cycle. A fast envelope into the synced VCO\'s FM sweeps its pitch up and down, and since the cycle keeps restarting at the master\'s pitch, you hear the harmonics scream instead of the note bending.\n\n' +
      '**Try:** turn the synced VCO\'s **Freq** for different vowels.',
    patch: build(
      [KEYS, ['mst', 'vco', { freq: -12 }], ['slv', 'vco', { freq: 7, fm: 0.28 }], ['sweep', 'adsr', { a: 0.001, d: 0.7, s: 0.15, r: 0.4 }],
        ['vcf', 'vcf', { cutoff: 4200, res: 0.12 }], ['env', 'adsr', { a: 0.004, d: 0.3, s: 0.75, r: 0.3 }], ['vca', 'vca', { level: 1 }],
        ['dly', 'delay', { time: 0.32, fb: 0.3, mix: 0.2 }], OUT, SCOPE],
      `keys.voct>mst.voct keys.voct>slv.voct mst.sin>slv.sync keys.gate>sweep.gate keys.gate>env.gate sweep.env>slv.fm
       slv.saw>vcf.in vcf.lpf>vca.in env.env>vca.cv vca.out>dly.in dly.out>out.l mst.sin>scope.ch1 slv.saw>scope.ch2`),
  },
  {
    name: 'MIDI mono lead', category: 'Leads',
    desc: 'A lead for a MIDI keyboard, with all of its controllers patched. Needs a MIDI keyboard and a browser with Web MIDI.\n\n' +
      'MIDI-CV in Mono mode plays the VCO:\n- **Mod wheel**: fades in vibrato (an LFO through a VCA whose CV is the wheel, into VCO FM).\n- **Pressure** (aftertouch): opens the filter.\n- **Pitch bend**: bends the note by two semitones.',
    patch: build(
      [['midi', 'midicv'], ['lfo', 'lfo', { rate: 5.5 }], ['vib', 'vca', { level: 1 }], ['vco', 'vco', { fm: 0.03 }],
        ['vcf', 'vcf', { cutoff: 900, res: 0.3, cv: 0.45 }], ['env', 'adsr', { a: 0.01, d: 0.4, s: 0.7, r: 0.35 }], ['vca', 'vca', { level: 0.7 }],
        ['dly', 'delay', { time: 0.38, fb: 0.35, mix: 0.25 }], OUT, SCOPE],
      `midi.v1>vco.voct midi.g1>env.gate lfo.sin>vib.in midi.mod>vib.cv vib.out>vco.fm midi.pres>vcf.cutoff
       vco.saw>vcf.in vcf.lpf>vca.in env.env>vca.cv vca.out>dly.in dly.out>out.l midi.mod>scope.ch1 midi.pres>scope.ch2`),
  },
  {
    name: 'Talking lead', category: 'Leads',
    desc: 'A lead that seems to speak: WAVE plays the Vowels wavetable, and every note slides from one vowel to another as its envelope falls. SLEW lets the pitch glide.\n\n' +
      '**Play:** a slow tune, one key at a time.\n\n' +
      '**Try:**\n- Turn **Position** to choose where the words end.\n- Turn **Pos CV** to the left to say them backwards.',
    patch: build(
      [KEYS, ['slew', 'slew', { rise1: 0.05, fall1: 0.05 }], ['vib', 'lfo', { rate: 5.2, amp: 0.05 }], ['wave', 'wave', { pos: 0.15, pcv: 0.7, fm: 0.05 }, { built: 'vowels' }],
        ['word', 'adsr', { a: 0.12, d: 0.7, s: 0.2, r: 0.4 }], ['env', 'adsr', { a: 0.02, d: 0.4, s: 0.85, r: 0.3 }], ['vca', 'vca'], touch(1.1), ['dly', 'delay', { time: 0.36, fb: 0.35, mix: 0.25 }], OUT, SCOPE],
      `keys.voct>slew.in1 slew.out1>wave.voct vib.tri>wave.fm keys.gate>word.gate word.env>wave.pos keys.gate>env.gate wave.out>vca.in env.env>vca.cv vca.out>vel.in keys.vel>vel.cv
       vel.out>dly.in dly.out>out.l vel.out>scope.ch1 word.env>scope.ch2`),
  },
  {
    name: 'Tearing lead', category: 'Leads',
    desc: 'The tearing sound of hard sync from a single oscillator: WAVE’s **Sync** warp starts its wave again several times in a round, and an envelope turns it down as each note dies away. Three copies of it, a little out of tune, make it wide.\n\n' +
      '**Play:** short riffs, low and high.\n\n' +
      '**Try:**\n- Choose another warp, such as **Bend** or **Squeeze**.\n- Turn **Unison** and **Detune**.\n- Turn **Position** for another wave to tear.',
    patch: build(
      [KEYS, ['wave', 'wave', { pos: 0.65, kind: 4, warp: 0.05, wcv: 0.75, uni: 3, det: 0.16 }, { built: 'classic' }], ['tear', 'adsr', { a: 0.005, d: 0.9, s: 0.15, r: 0.5 }],
        ['env', 'adsr', { a: 0.004, d: 0.4, s: 0.8, r: 0.25 }], ['vcal', 'vca'], ['vcar', 'vca'], ['echo', 'ddl', { time: 0.3, fb: 0.3, mix: 0.2 }], OUT, SCOPE],
      `keys.voct>wave.voct keys.gate>tear.gate tear.env>wave.warp keys.gate>env.gate wave.out>vcal.in wave.out2>vcar.in env.env>vcal.cv env.env>vcar.cv
       vcal.out>echo.inl vcar.out>echo.inr echo.outl>out.l echo.outr>out.r vcal.out>scope.ch1 tear.env>scope.ch2`),
  },
];
