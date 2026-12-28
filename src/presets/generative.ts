// Built-in instruments, Generative: generative instruments: music that writes itself from chance and rules.
import { build } from '../presetKit';
import { OUT, SCOPE, MIX0 } from './parts';
import type { Preset } from './index';

/** The built-in instruments in the category Generative. */
export const GENERATIVE: Preset[] = [
  {
    name: 'Stumbling sequencer', category: 'Generative',
    desc: 'CLOCK passes through COIN before it reaches SEQ-3x8\'s Clk input, so about one step in five is held back and the melody stumbles; each skipped step plays a hi-hat instead. A slow LFO square on the Steps input switches the pattern between 4 and 8 steps. CV 2 and CV 3 move MACRO\'s Timbre and Morph.\n\n' +
      '**Play:** press **Run** on CLOCK, or hold a key: its note moves the melody.\n\n' +
      '**Try:** turn **Prob 1** on COIN.',
    patch: build(
      [['clock', 'clock', { bpm: 120 }], ['coin', 'coin', { prob1: 0.2 }], ['bars', 'lfo', { rate: 0.12, amp: 0.5, ofst: 1 }],
        ['seq', 'seq3', { run: 1, steps: 4, thru: 1, a0: 0, a1: 0.125, a2: 0.2917, a3: 0.4167, a4: 0.5, a5: 0.625, a6: 0.2917, a7: 0.7917,
          b0: 0.3, b1: 0.6, b2: 0.2, b3: 0.9, b4: 0.5, b5: 1, b6: 0.4, b7: 0.7, c0: 0.8, c1: 0.4, c2: 0.6, c3: 0.2, c4: 1, c5: 0.3, c6: 0.7, c7: 0.5 }],
        ['osc', 'macro', { model: 0, freq: -12, harm: 0.3, timbre: 0.25, morph: 0.4, tcv: 0.8, mcv: 0.6, decay: 0.4, color: 0.7 }],
        ['hat', 'hat', { decay: 0.05 }], ['mix', 'mix', { ...MIX0, l1: 0.8, l2: 0.35 }],
        ['dly', 'delay', { time: 0.375, fit: 1, fb: 0.35, mix: 0.25 }], OUT, SCOPE],
      `clock.x4>coin.in1 coin.a1>seq.clk coin.b1>hat.trig bars.sqr>seq.steps
       seq.cv1>osc.voct seq.cv2>osc.timbre seq.cv3>osc.morph seq.trig>osc.trig osc.out>mix.i1 hat.out>mix.i2
       mix.out>dly.in dly.out>out.l coin.a1>scope.ch1 seq.steps>scope.ch2`),
  },
  {
    name: 'Generative bells', category: 'Generative',
    desc: 'A piece that plays itself.\n\n' +
      'Two slow LFOs at unrelated rates are added in a MIX and QUANT turns their sum into notes of the song’s chords, or of A minor pentatonic while the song has none, for a MACRO Modal bell. COIN decides on each tick of a clock LFO whether the bell is struck. A second, slower clock on COIN\'s channel 2, in latch mode, now and then holds PLATE\'s Freeze open, so a chord of bells hangs in the air while new ones ring over it.\n\n' +
      '**Try:** turn the **Prob** knobs for more or fewer notes.',
    patch: build(
      [['lfo1', 'lfo', { rate: 0.07, amp: 0.35 }], ['lfo2', 'lfo', { rate: 0.19, amp: 0.2 }], ['tick', 'lfo', { rate: 3, amp: 1 }], ['slow', 'lfo', { rate: 0.15, amp: 1 }],
        ['add', 'mix', { ...MIX0, l1: 1, l2: 1, master: 1 }],
        ['quant', 'quant', { song: 1, n1: 0, n3: 0, n5: 0, n6: 0, n8: 0, n10: 0, n11: 0 }],
        ['coin', 'coin', { prob1: 0.6, prob2: 0.35, lat2: 1 }],
        ['osc', 'macro', { model: 12, harm: 0.35, timbre: 0.55, morph: 0.6 }],
        ['plate', 'plate', { dry: 0.55, wet: 0.4, size: 0.75, decay: 0.62, predelay: 0.04, mspeed: 0.3, mdepth: 0.6 }], OUT, SCOPE],
      `lfo1.tri>add.i1 lfo2.sin>add.i2 add.out>quant.in quant.out>osc.voct tick.sqr>coin.in1 coin.a1>osc.trig
       slow.sqr>coin.in2 coin.b2>plate.freeze osc.out>plate.l plate.l>out.l plate.r>out.r quant.out>scope.ch1 coin.b2>scope.ch2`),
  },
  {
    name: 'Changes every bar', category: 'Generative',
    desc: 'A slower division of the clock changes the music once a bar.\n\n' +
      'CLOCK ×4 steps a SEQ-3x8 bass riff, while ÷4 (once every four beats) makes S&H pick a new random voltage. ATTEN shrinks it, a MIX adds it to the riff, and QUANT keeps the result in the chords of the song, or in C minor while the song has none, so the riff moves to a new place every bar.\n\n' +
      '**Play:** press **Run** on CLOCK.',
    patch: build(
      [['clock', 'clock', { bpm: 118 }],
        ['seq', 'seq3', { thru: 1, a0: 0, a1: 0, a2: 0.5, a3: 0, a4: 0.125, a5: 0, a6: 0.2917, a7: 0.4167 }],
        ['sh', 'sh'], ['atten', 'atten', { att1: 0.07 }], ['add', 'mix', { ...MIX0, l1: 1, l2: 1, master: 1 }],
        ['quant', 'quant', { song: 1, n1: 0, n4: 0, n6: 0, n9: 0, n11: 0 }],
        ['vco', 'vco', { freq: -24 }], ['vcf', 'vcf', { cutoff: 260, res: 0.45, cv: 0.4, drive: 0.2 }], ['env', 'adsr', { a: 0.002, d: 0.16, s: 0.3, r: 0.06 }], ['vca', 'vca', { level: 0.55 }],
        ['dly', 'delay', { time: 0.38, fit: 1, fb: 0.3, mix: 0.2 }], OUT, SCOPE],
      `clock.x4>seq.clk clock.reset>seq.reset clock.run>seq.run clock.d4>sh.trig1 sh.out1>atten.in1
       seq.cv1>add.i1 atten.out1>add.i2 add.out>quant.in quant.out>vco.voct
       vco.saw>vcf.in vcf.lpf>vca.in seq.trig>env.gate env.env>vca.cv env.env>vcf.cutoff vca.out>dly.in dly.out>out.l
       atten.out1>scope.ch1 quant.out>scope.ch2`),
  },
  {
    name: 'Random melody', category: 'Generative',
    desc: 'The classic generative patch.\n\n' +
      'On every beat of an LFO clock, S&H samples its built-in noise. ATTEN narrows that random voltage to about two octaves, and QUANT snaps it to the chords of the song, or to C minor pentatonic while the song has none, so every note is new but always fits. The same clock gates the envelope.\n\n' +
      '**Try:**\n- Turn **Atten 1** for a wider or narrower range.\n- Change the scale on QUANT.',
    patch: build(
      [['clock', 'lfo', { rate: 4, amp: 1 }], ['sh', 'sh'], ['atten', 'atten', { att1: 0.22 }],
        ['quant', 'quant', { song: 1, n1: 0, n2: 0, n4: 0, n6: 0, n8: 0, n9: 0, n11: 0 }],
        ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 1200, res: 0.3, cv: 0.4 }], ['env', 'adsr', { a: 0.002, d: 0.2, s: 0.45, r: 0.12 }], ['vca', 'vca'],
        ['dly', 'delay', { time: 0.375, fit: 1, fb: 0.35, mix: 0.25 }], OUT, SCOPE],
      `clock.sqr>sh.trig1 sh.out1>atten.in1 atten.out1>quant.in quant.out>vco.voct
       vco.saw>vcf.in vcf.lpf>vca.in clock.sqr>env.gate env.env>vca.cv env.env>vcf.cutoff vca.out>dly.in dly.out>out.l
       sh.out1>scope.ch1 quant.out>scope.ch2`),
  },
  {
    name: 'Self-cycling bounce', category: 'Generative',
    desc: 'FUNC channel 1 cycles on its own as a clock, its speed drifting with a slow LFO on Time 1. At the end of each cycle, EOC 1 triggers channel 2, a short envelope, and S&H picks a new random note, which QUANT moves to the chord of the song there now, or to C minor pentatonic while the song has none.\n\n' +
      '**Try:** turn **Rise 1** and **Fall 1** to change the speed and swing.',
    patch: build(
      [['func', 'func', { rise1: 0.04, fall1: 0.22, curve1: -0.5, cycle1: 1, rise2: 0.003, fall2: 0.5, curve2: 0.3 }], ['lfo', 'lfo', { rate: 0.08, amp: 0.15 }],
        ['sh', 'sh'], ['atten', 'atten', { att1: 0.25 }], ['quant', 'quant', { song: 1, n1: 0, n2: 0, n4: 0, n6: 0, n8: 0, n9: 0, n11: 0 }],
        ['vco', 'vco', { freq: 12 }], ['vca', 'vca', { level: 0.6 }], ['plate', 'plate', { dry: 0.9, wet: 0.45, size: 0.6, decay: 0.6 }], OUT, SCOPE],
      `lfo.sin>func.time1 func.eoc1>func.trig2 func.eoc1>sh.trig1 sh.out1>atten.in1 atten.out1>quant.in quant.out>vco.voct
       vco.saw>vca.in func.out2>vca.cv vca.out>plate.l plate.l>out.l plate.r>out.r func.out1>scope.ch1 func.out2>scope.ch2`),
  },
  {
    name: 'Comparator melody', category: 'Generative',
    desc: 'Two LFOs at unrelated speeds are added in a MIX, and LOGIC\'s comparator plays a note whenever their sum rises above Threshold. Each note lasts as long as the sum stays above it, and S&H picks its pitch, so the melody never quite repeats. QUANT keeps it in the chords of the song, or in C minor pentatonic while the song has none.\n\n' +
      '**Try:** raise **Threshold** for fewer, shorter notes.',
    patch: build(
      [['lfo1', 'lfo', { rate: 1.3, amp: 1 }], ['lfo2', 'lfo', { rate: 0.71, amp: 1 }], ['mix', 'mix', { ...MIX0, l1: 0.5, l2: 0.5, master: 1 }],
        ['logic', 'logic', { th: 1.2 }], ['sh', 'sh'], ['atten', 'atten', { att1: 0.3 }], ['quant', 'quant', { song: 1, n1: 0, n2: 0, n4: 0, n6: 0, n8: 0, n9: 0, n11: 0 }],
        ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 900, res: 0.3, cv: 0.4 }], ['env', 'adsr', { a: 0.005, d: 0.3, s: 0.4, r: 0.4 }], ['vca', 'vca', { level: 1 }],
        ['plate', 'plate', { dry: 0.9, wet: 0.45, size: 0.6, decay: 0.6 }], OUT, SCOPE],
      `lfo1.sin>mix.i1 lfo2.tri>mix.i2 mix.out>logic.in logic.gt>env.gate logic.gt>sh.trig1 sh.out1>atten.in1 atten.out1>quant.in
       quant.out>vco.voct vco.saw>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff vca.out>plate.l plate.l>out.l plate.r>out.r
       mix.out>scope.ch1 logic.gt>scope.ch2`),
  },
  {
    name: 'Random decay plucks', category: 'Generative',
    desc: 'Every note rings for a different time.\n\n' +
      'S&H takes a new random voltage on each SEQ-8 gate, ATTEN scales it to about ±2 V, and that goes into ADSR\'s D CV input: each volt doubles the Decay, so notes come out anywhere from clipped to long and ringing.\n\n' +
      '**Play:** press **Run** on SEQ-8.',
    patch: build(
      [['seq', 'seq', { bpm: 132, len: 0.3, p0: 0, p1: 7, p2: 12, p3: 3, p4: 10, p5: 7, p6: 15, p7: 5, g0: 1, g1: 1, g2: 1, g3: 1, g4: 1, g5: 1, g6: 1, g7: 1 }],
        ['sh', 'sh'], ['atten', 'atten', { att1: 0.4 }], ['vco', 'vco', { freq: 0 }], ['vcf', 'vcf', { cutoff: 1500, res: 0.3, cv: 0.35 }],
        ['env', 'adsr', { a: 0.001, d: 0.18, s: 0, r: 0.2 }], ['vca', 'vca', { level: 0.6 }], ['plate', 'plate', { dry: 0.85, wet: 0.45, size: 0.6, decay: 0.6 }], OUT, SCOPE],
      `seq.voct>vco.voct seq.gate>env.gate seq.gate>sh.trig1 sh.out1>atten.in1 atten.out1>env.dcv atten.out1>env.rcv
       vco.saw>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff vca.out>plate.l plate.l>out.l plate.r>out.r atten.out1>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Turing melody', category: 'Generative',
    desc: 'TURING invents an eight-step melody and repeats it, flipping a step now and then (Change 8%), so the tune slowly drifts. QUANT keeps it in the chords of the song, or in C minor pentatonic while the song has none, and TURING’s Gate output decides which steps play.\n\n' +
      '**Play:** press **Run** on CLOCK.\n\n' +
      '**Try:**\n- Turn **Change** to 0 to lock a phrase you like, or up to 50% for constant surprise.\n- Turn **Length** for longer or shorter loops.',
    patch: build(
      [['clock', 'clock', { bpm: 104 }], ['tur', 'turing', { len: 8, change: 0.08, range: 2 }], ['quant', 'quant', { song: 1, n1: 0, n2: 0, n4: 0, n6: 0, n8: 0, n9: 0, n11: 0 }],
        ['vco', 'vco', { pw: 0.3 }], ['vcf', 'vcf', { cutoff: 1100, res: 0.35, cv: 0.4 }], ['env', 'adsr', { a: 0.003, d: 0.35, s: 0.2, r: 0.3 }],
        ['vca', 'vca', { level: 0.6 }], ['dly', 'delay', { time: 0.43, fit: 1, fb: 0.35, mix: 0.25 }], ['plate', 'plate', { dry: 0.9, wet: 0.35, size: 0.6 }], OUT, SCOPE],
      `clock.x2>tur.clk tur.cv>quant.in quant.out>vco.voct tur.gate>env.gate vco.sqr>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff
       vca.out>dly.in dly.out>plate.l plate.l>out.l plate.r>out.r tur.cv>scope.ch1 tur.gate>scope.ch2`),
  },
  {
    name: 'In time with the song', category: 'Generative',
    desc: 'A random melody that keeps to the song instead of a clock of its own: TRACK IN hands the song’s beat to TURING, and QUANT keeps the tune in the chords of the song, or in C minor pentatonic while the song has none.\n\n' +
      '**Play:** press **Play** in the toolbar, or Space. Change the tempo there and the melody follows.\n\n' +
      '**Try:**\n- Turn **Clock** on TRACK IN for notes twice or half as fast.\n- Put chords in the row over the tracks (**Chords** in the tracks’ toolbar): the melody changes with them.\n- Turn **Song** on QUANT to Key for a freer tune, or to Off to choose the notes yourself.\n- Add a track with a drum pattern: the two stay together.',
    patch: build(
      [['trk', 'trackin', { rate: 1 }], ['tur', 'turing', { len: 8, change: 0.05, range: 2 }], ['quant', 'quant', { song: 1, n1: 0, n2: 0, n4: 0, n6: 0, n8: 0, n9: 0, n11: 0 }],
        ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 900, res: 0.3, cv: 0.4 }], ['env', 'adsr', { a: 0.003, d: 0.3, s: 0.25, r: 0.3 }],
        ['vca', 'vca', { level: 0.6 }], ['plate', 'plate', { dry: 0.9, wet: 0.35, size: 0.6 }], OUT, SCOPE],
      `trk.clk>tur.clk tur.cv>quant.in quant.out>vco.voct tur.gate>env.gate vco.saw>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff
       vca.out>plate.l plate.l>out.l plate.r>out.r tur.cv>scope.ch1 tur.gate>scope.ch2`),
  },
  {
    name: 'Turing bass and lead', category: 'Generative',
    desc: 'Two TURING random loopers on one CLOCK: a four-step bass on quarter notes and a sixteen-step lead on sixteenths, both in C minor pentatonic, or in the chords of the song when it has some.\n\n' +
      'The lead plays its Gate steps and a soft hi-hat plays its Inv steps, so the two always interlock.\n\n' +
      '**Play:** press **Run** on CLOCK.\n\n' +
      '**Try:** turn each **Change** knob to let one part wander while the other stays locked.',
    patch: build(
      [['clock', 'clock', { bpm: 100 }],
        ['bass', 'turing', { len: 4, change: 0.03, range: 1 }], ['qb', 'quant', { song: 1, n1: 0, n2: 0, n4: 0, n6: 0, n8: 0, n9: 0, n11: 0 }], ['vcob', 'vco', { freq: -24 }],
        ['vcfb', 'vcf', { cutoff: 500, res: 0.3, cv: 0.35 }], ['envb', 'adsr', { a: 0.003, d: 0.3, s: 0.5, r: 0.15 }], ['vcab', 'vca', { level: 0.6 }],
        ['lead', 'turing', { len: 16, change: 0.06, range: 1.5 }], ['ql', 'quant', { song: 1, n1: 0, n2: 0, n4: 0, n6: 0, n8: 0, n9: 0, n11: 0 }], ['vcol', 'vco'],
        ['vcfl', 'vcf', { cutoff: 1500, res: 0.25, cv: 0.35 }], ['envl', 'adsr', { a: 0.002, d: 0.15, s: 0, r: 0.12 }], ['vcal', 'vca', { level: 0.45 }],
        ['noise', 'noise'], ['envh', 'adsr', { a: 0.001, d: 0.04, s: 0, r: 0.03 }], ['vcah', 'vca', { level: 0.12 }],
        ['mix', 'mix', { l1: 0.9, l2: 0.8, l3: 0.6, l4: 0, master: 0.8 }], ['plate', 'plate', { dry: 0.9, wet: 0.3, size: 0.5 }], OUT, SCOPE],
      `clock.x1>bass.clk bass.cv>qb.in qb.out>vcob.voct bass.gate>envb.gate bass.inv>envb.gate vcob.saw>vcfb.in vcfb.lpf>vcab.in envb.env>vcab.cv envb.env>vcfb.cutoff
       clock.x4>lead.clk lead.cv>ql.in ql.out>vcol.voct lead.gate>envl.gate vcol.sqr>vcfl.in vcfl.lpf>vcal.in envl.env>vcal.cv envl.env>vcfl.cutoff
       lead.inv>envh.gate noise.white>vcah.in envh.env>vcah.cv
       vcab.out>mix.i1 vcal.out>mix.i2 vcah.out>mix.i3 mix.out>plate.l plate.l>out.l plate.r>out.r bass.cv>scope.ch1 lead.cv>scope.ch2`),
  },
  {
    name: 'Wandering melody', category: 'Generative',
    desc: 'A melody that makes itself up from the chords of the song, for a track: it plays while the track holds a note, higher or lower with it.\n\n' +
      'TURING loops eight random steps and changes one now and then. QUANT, with **Song** on Chords, moves each to a note of the chord there now, so it always fits. LOGIC lets a step through only while TRACK IN’s gate is open.\n\n' +
      '**Play:** put chords in the row over the tracks (**Chords** in the tracks’ toolbar), draw a long note on the track where the melody should play, and press Play. Without chords it keeps to the song’s key, or to C minor pentatonic.\n\n' +
      '**Try:**\n- turn **Change** on TURING to 0 to keep a melody you like\n- turn **Range** for a narrower or wider tune\n- turn **Song** on QUANT to Key for a freer tune',
    patch: build(
      [['trk', 'trackin', { rate: 1 }], ['tur', 'turing', { len: 8, change: 0.06, range: 1.5 }], ['quant', 'quant', { song: 1, n1: 0, n2: 0, n4: 0, n6: 0, n8: 0, n9: 0, n11: 0 }],
        ['logic', 'logic'], ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 900, res: 0.2, cv: 0.4 }], ['env', 'adsr', { a: 0.004, d: 0.28, s: 0, r: 0.2 }], ['vca', 'vca', { level: 0.6 }],
        ['dly', 'delay', { time: 0.54, fb: 0.4, mix: 0.3 }], ['plate', 'plate', { dry: 0.85, wet: 0.35, size: 0.7 }], OUT, SCOPE],
      `trk.clk>tur.clk tur.cv>quant.in quant.out>vco.voct tur.gate>logic.a trk.gate>logic.b logic.and>env.gate vco.tri>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff
       vca.out>dly.in dly.out>plate.l plate.l>out.l plate.r>out.r quant.out>scope.ch1 vca.out>scope.ch2`),
  },
  {
    name: 'Gated bells', category: 'Generative',
    desc: 'Bells that choose their own notes, for a track: they play while the track holds a note, higher or lower with it.\n\n' +
      'Two slow LFOs at unrelated rates and the note’s pitch are added in a MIX, and QUANT turns their sum into notes of the song’s chords, or of A minor pentatonic while the song has none. On each beat of TRACK IN’s clock, COIN decides whether a bell is struck. TRACK IN’s gate opens a VCA after them, and lets them fade when the note ends.\n\n' +
      '**Play:** draw a long note on the track where the bells should play, then press Play from its start. Or hold a key.\n\n' +
      '**Try:** turn **Prob 1** on COIN for more or fewer bells.',
    patch: build(
      [['trk', 'trackin', { rate: 1 }], ['lfo1', 'lfo', { rate: 0.07, amp: 0.35 }], ['lfo2', 'lfo', { rate: 0.19, amp: 0.2 }], ['add', 'mix', { ...MIX0, l1: 1, l2: 1, l3: 1, master: 1 }],
        ['quant', 'quant', { song: 1, n1: 0, n3: 0, n5: 0, n6: 0, n8: 0, n10: 0, n11: 0 }], ['coin', 'coin', { prob1: 0.6 }],
        ['osc', 'macro', { model: 12, harm: 0.35, timbre: 0.5, morph: 0.6 }], ['env', 'adsr', { a: 0.002, d: 0.01, s: 1, r: 3 }], ['vca', 'vca'],
        ['plate', 'plate', { dry: 0.5, wet: 0.5, size: 0.8, decay: 0.72, predelay: 0.04, mspeed: 0.3, mdepth: 0.6 }], OUT, SCOPE],
      `lfo1.tri>add.i1 lfo2.sin>add.i2 trk.voct>add.i3 add.out>quant.in quant.out>osc.voct trk.clk>coin.in1 coin.a1>osc.trig trk.gate>env.gate env.env>vca.cv
       osc.out>vca.in vca.out>plate.l plate.l>out.l plate.r>out.r quant.out>scope.ch1 vca.out>scope.ch2`),
  },
];
