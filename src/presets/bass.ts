// Built-in instruments, Bass: bass instruments.
import { build } from '../presetKit';
import { KEYS, KEYS_AT, OUT, SCOPE, MIX0, touch } from './parts';
import type { Preset } from './index';

/** The built-in instruments in the category Bass. */
export const BASS: Preset[] = [
  {
    name: 'Transposed sequence', category: 'Bass',
    desc: 'A MIX used for voltages rather than sound: it adds TRACK IN\'s V/Oct to SEQ-8\'s V/Oct, so each key you press moves the bass line to a new root. C plays it as written.\n\n' +
      '**Play:** hold single keys, one after another: the line runs while a key is down. On a track it runs while a note lasts.\n\n**Try:** press **Run** on SEQ-8 for a line that goes on between the keys.',
    patch: build(
      [['trk', 'trackin'], ['seq', 'seq', { track: 0, bpm: 116, len: 0.35, p0: 0, p1: 0, p2: 12, p3: 0, p4: 7, p5: 0, p6: 10, p7: 12, g0: 1, g1: 1, g2: 1, g3: 0, g4: 1, g5: 1, g6: 1, g7: 1 }],
        ['add', 'mix', { ...MIX0, l1: 1, l2: 1, master: 1 }], ['vco', 'vco', { freq: -24 }],
        ['vcf', 'vcf', { cutoff: 220, res: 0.55, cv: 0.45, drive: 0.35 }], ['env', 'adsr', { a: 0.002, d: 0.18, s: 0.25, r: 0.1 }], ['vca', 'vca'],
        ['dly', 'delay', { time: 0.39, fit: 1, fb: 0.3, mix: 0.2 }], OUT, SCOPE],
      `trk.voct>add.i1 seq.voct>add.i2 add.out>vco.voct vco.saw>vcf.in vcf.lpf>vca.in vca.out>dly.in dly.out>out.l
       seq.gate>env.gate env.env>vca.cv env.env>vcf.cutoff vca.out>scope.ch1 add.out>scope.ch2`),
  },
  {
    name: 'Growl cascade', category: 'Bass',
    desc: 'An LFO running at audio rate (55 Hz) goes through ATTEN into the filter cutoff, so the filter opens and closes 55 times a second and the bass growls; ATTEN sets how hard.\n\n' +
      'Then DDL-2 in Cascade mode gives two rhythms of echo at once: Out L carries the first delay and Out R the second one inside its feedback loop.\n\n' +
      '**Play:** play low notes.\n\n' +
      '**Try:**\n- Turn ATTEN\'s **Atten 1**.\n- Turn the LFO **Rate**.',
    patch: build(
      [KEYS, ['vco1', 'vco', { freq: -24 }], ['vco2', 'vco', { freq: -24, fine: 0.1 }], ['mix', 'mix', { ...MIX0, poly: 1, l1: 0.6, l2: 0.5 }],
        ['growl', 'lfo', { rate: 55, amp: 1 }], ['atten', 'atten', { att1: 0.6 }],
        ['vcf', 'vcf', { cutoff: 380, res: 0.5, cv: 0.35, drive: 0.5 }], ['env', 'adsr', { a: 0.005, d: 0.4, s: 0.6, r: 0.25 }], ['vca', 'vca', { level: 0.55 }],
        ['echo', 'ddl', { mode: 3, time: 0.6, tr: -0.12, fb: 0.4, mix: 0.4 }], OUT, SCOPE],
      `keys.pv>vco1.voct keys.pv>vco2.voct vco1.saw>mix.i1 vco2.sqr>mix.i2 mix.out>vcf.in
       growl.tri>atten.in1 atten.out1>vcf.cutoff keys.pg>env.gate env.env>vcf.cutoff env.env>vca.cv vcf.lpf>vca.in
       vca.out>echo.inl echo.outl>out.l echo.outr>out.r vca.out>scope.ch1 atten.out1>scope.ch2`),
  },
  {
    name: 'Fat bass', category: 'Bass', gm: 39,
    desc: 'Saw and square two octaves down, slightly detuned, through a resonant filter with a snappy envelope.',
    patch: build(
      [KEYS_AT(-2), ['vco1', 'vco'], ['vco2', 'vco', { fine: 0.1 }], ['mix', 'mix', { ...MIX0, l1: 0.7, l2: 0.55, poly: 1 }],
        ['vcf', 'vcf', { cutoff: 160, res: 0.45, cv: 0.4 }], ['env', 'adsr', { a: 0.003, d: 0.25, s: 0.35, r: 0.12 }], ['vca', 'vca'], touch(1.8), OUT, SCOPE],
      `keys.pv>vco1.voct keys.pv>vco2.voct vco1.saw>mix.i1 vco2.sqr>mix.i2 mix.out>vcf.in vcf.lpf>vca.in vca.out>vel.in keys.pvel>vel.cv vel.out>out.l
       keys.pg>env.gate env.env>vca.cv env.env>vcf.cutoff vca.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Acid sequence', category: 'Bass',
    desc: 'A squelchy, high-resonance bass line driven by SEQ-8.\n\n' +
      '**Play:** press **Run**, or hold a key: it plays while you hold it, from that note.\n\n' +
      '**Try:** turn **Cutoff**, **Res** and **Drive** as it plays.',
    patch: build(
      [['seq', 'seq', { bpm: 128, len: 0.4, p0: 0, p1: 0, p2: 12, p3: 0, p4: 3, p5: 0, p6: 10, p7: 7, g0: 1, g1: 1, g2: 1, g3: 0, g4: 1, g5: 1, g6: 1, g7: 1 }],
        ['vco', 'vco', { freq: -24 }], ['vcf', 'vcf', { cutoff: 260, res: 0.75, cv: 0.5 }], ['env', 'adsr', { a: 0.002, d: 0.2, s: 0.1, r: 0.1 }],
        ['vca', 'vca'], ['dly', 'delay', { time: 0.35, fit: 1, fb: 0.35, mix: 0.25 }], OUT, SCOPE],
      `seq.voct>vco.voct vco.saw>vcf.in vcf.lpf>vca.in vca.out>dly.in dly.out>out.l seq.gate>env.gate
       env.env>vca.cv env.env>vcf.cutoff vca.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Three-row bassline', category: 'Bass',
    desc: 'SEQ-3x8 plays a bass line.\n\n' +
      'CV 1 is the pitch, CV 2 opens the filter step by step and CV 3 adds resonance accents. Clk thru turns Trig into gates for the ADSR.\n\n' +
      '**Play:** press **Run**.\n\n' +
      '**Try:** turn the knobs of each row.',
    patch: build(
      [['seq', 'seq3', { bpm: 118, thru: 1, a0: 0.0, a1: 0.0, a2: 0.5, a3: 0.0, a4: 0.125, a5: 0.0, a6: 0.625, a7: 0.4167, b0: 0.9, b1: 0.3, b2: 0.6, b3: 0.2, b4: 0.8, b5: 0.3, b6: 1, b7: 0.5, c0: 1, c1: 0, c2: 0, c3: 0.5, c4: 1, c5: 0, c6: 0.5, c7: 0, t0: 1, t1: 1, t2: 1, t3: 0, t4: 1, t5: 1, t6: 1, t7: 1 }],
        ['vco', 'vco', { freq: -24 }], ['vcf', 'vcf', { cutoff: 200, res: 0.3, cv: 0.35, drive: 0.3, rescv: 0.5 }],
        ['env', 'adsr', { a: 0.002, d: 0.18, s: 0.3, r: 0.08 }], ['vca', 'vca'], ['dly', 'delay', { time: 0.38, fit: 1, fb: 0.25, mix: 0.18 }], OUT, SCOPE],
      `seq.cv1>vco.voct vco.saw>vcf.in vcf.lpf>vca.in vca.out>dly.in dly.out>out.l seq.trig>env.gate env.env>vca.cv
       env.env>vcf.cutoff seq.cv2>vcf.cutoff seq.cv3>vcf.res vca.out>scope.ch1 seq.cv2>scope.ch2`),
  },
  {
    name: 'Gliding bassline', category: 'Bass',
    desc: 'An acid bass line whose notes slide into each other.\n\n' +
      'SLEW sits between SEQ-3x8\'s CV 1 and the VCO, so every jump in pitch becomes a short exponential glide, the portamento of a classic bass synth.\n\n' +
      '**Play:** press **Run**.\n\n' +
      '**Try:**\n- Turn **Rise 1** and **Fall 1** for slower or faster slides.\n- Set **Rise** short and **Fall** long to glide only downwards.',
    patch: build(
      [['seq', 'seq3', { bpm: 124, thru: 1, a0: 0, a1: 0.5, a2: 0, a3: 0.25, a4: 0.5417, a5: 0.125, a6: 0.5, a7: 0.2917, t3: 0 }],
        ['slew', 'slew', { rise1: 0.07, fall1: 0.07, shape1: 1 }],
        ['vco', 'vco', { freq: -24 }], ['vcf', 'vcf', { cutoff: 240, res: 0.72, cv: 0.5, drive: 0.4 }],
        ['env', 'adsr', { a: 0.002, d: 0.2, s: 0.25, r: 0.08 }], ['vca', 'vca', { level: 0.55 }], ['dly', 'delay', { time: 0.36, fit: 1, fb: 0.35, mix: 0.25 }], OUT, SCOPE],
      `seq.cv1>slew.in1 slew.out1>vco.voct vco.saw>vcf.in vcf.lpf>vca.in seq.trig>env.gate env.env>vca.cv env.env>vcf.cutoff
       vca.out>dly.in dly.out>out.l seq.cv1>scope.ch1 slew.out1>scope.ch2`),
  },
  {
    name: 'Fuzz bass', category: 'Bass', gm: 40,
    desc: 'A saw bass driven hard through FOLD\'s Drive for fuzz, then tamed by a low-pass filter that the envelope opens on each note.\n\n' +
      '**Try:**\n- Turn **Drive** down for a cleaner growl.\n- Add a little **Fold** for a buzzier edge.',
    patch: build(
      [KEYS_AT(-2), ['vco', 'vco'], ['fold', 'fold', { fold: 0.05, drive: 0.7 }], ['vcf', 'vcf', { cutoff: 250, res: 0.3, cv: 0.45 }],
        ['env', 'adsr', { a: 0.003, d: 0.3, s: 0.5, r: 0.15 }], ['vca', 'vca', { level: 0.6 }], touch(0.65), OUT, SCOPE],
      `keys.pv>vco.voct vco.saw>fold.in fold.out>vcf.in vcf.lpf>vca.in keys.pg>env.gate env.env>vca.cv env.env>vcf.cutoff
       vca.out>vel.in keys.pvel>vel.cv vel.out>out.l vel.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Note-synced wobble', category: 'Bass',
    desc: 'A wobble bass whose wobble starts afresh on every note.\n\n' +
      'SEQ-8\'s Gate goes into the LFO\'s Reset input as well as the ADSR, so each note gets the same filter sweep from the top, however long the LFO cycle.\n\n' +
      '**Play:** press **Run** on SEQ-8.\n\n' +
      '**Try:** pull the **Reset** cable out to hear the wobble drift against the notes.',
    patch: build(
      [['seq', 'seq', { bpm: 100, len: 0.8, p0: -12, p1: -12, p2: 0, p3: -12, p4: -9, p5: -12, p6: -5, p7: -7, g0: 1, g1: 0, g2: 1, g3: 1, g4: 1, g5: 0, g6: 1, g7: 1 }],
        ['lfo', 'lfo', { rate: 3.3 }], ['vco', 'vco', { freq: -24 }], ['vcf', 'vcf', { cutoff: 260, res: 0.6, cv: 0.55, drive: 0.3 }],
        ['env', 'adsr', { a: 0.003, d: 0.25, s: 0.8, r: 0.08 }], ['vca', 'vca', { level: 0.5 }], OUT, SCOPE],
      `seq.voct>vco.voct seq.gate>env.gate seq.gate>lfo.reset lfo.saw>vcf.cutoff vco.saw>vcf.in vcf.lpf>vca.in env.env>vca.cv
       vca.out>out.l lfo.saw>scope.ch1 seq.gate>scope.ch2`),
  },
  {
    name: 'Gated acid', category: 'Bass',
    desc: 'An acid line from SEQ-8, for a track: it plays while the track holds a note, from that note.\n\n' +
      'LOGIC lets the sequencer’s gate through only while TRACK IN’s gate is open too, and TRACK IN’s V/Oct into **Transp** moves the line with the note: C4 plays it as written. QUANT moves its notes to the chord of the song there now, and leaves them as they are while the song has no chords or key. A slow LFO opens and closes the filter.\n\n' +
      '**Play:** draw a long note on the track where the line should play, then press Play from its start.\n\n' +
      '**Try:**\n- turn **Cutoff** and **Res** on VCF\n- change the steps on SEQ-8\n- unplug **Transp** on SEQ-8 for the same line whatever the note\n- turn **Song** on QUANT to Off for the same notes over every chord',
    patch: build(
      [['trk', 'trackin'], ['seq', 'seq', { track: 0, run: 1, len: 0.45, p0: 0, p1: 0, p2: 12, p3: 0, p4: 3, p5: 0, p6: 10, p7: 7, g0: 1, g1: 1, g2: 1, g3: 0, g4: 1, g5: 1, g6: 1, g7: 1 }],
        ['quant', 'quant', { song: 1 }], ['and', 'logic'], ['lfo', 'lfo', { rate: 0.05, amp: 0.25 }], ['vco', 'vco', { freq: -12 }], ['vcf', 'vcf', { cutoff: 420, res: 0.7, cv: 0.45 }],
        ['env', 'adsr', { a: 0.002, d: 0.18, s: 0.1, r: 0.08 }], ['vca', 'vca', { level: 0.8 }], ['dly', 'delay', { time: 0.363, fit: 1, fb: 0.4, mix: 0.3 }], OUT, SCOPE],
      `trk.voct>seq.offs trk.gate>and.a seq.gate>and.b and.and>env.gate seq.voct>quant.in quant.out>vco.voct vco.saw>vcf.in lfo.tri>vcf.cutoff env.env>vcf.cutoff
       vcf.lpf>vca.in env.env>vca.cv vca.out>dly.in dly.out>out.l vca.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Snarling bass', category: 'Bass',
    desc: 'A bass that snarls as each note begins and then settles: an envelope runs WAVE back through the Growl wavetable, with a sine underneath for weight.\n\n' +
      '**Try:**\n- Turn **Position** for a rougher or rounder note.\n- Turn **Decay** for a longer snarl.\n- Turn **Amount** on the LFO up for a wobble.',
    patch: build(
      [KEYS_AT(-2), ['wave', 'wave', { pos: 0.08, pcv: 0.6 }, { built: 'growl' }], ['sub', 'vco'], ['mix', 'mix', { ...MIX0, poly: 1, l1: 0.75, l2: 0.5 }],
        ['snarl', 'adsr', { a: 0.004, d: 0.35, s: 0.25, r: 0.2 }], ['lfo', 'lfo', { rate: 3, amp: 0.12 }], ['vcf', 'vcf', { cutoff: 2600, res: 0.15, cv: 0.2 }],
        ['env', 'adsr', { a: 0.003, d: 0.4, s: 0.8, r: 0.12 }], ['vca', 'vca'], touch(0.85), OUT, SCOPE],
      `keys.pv>wave.voct keys.pv>sub.voct keys.pg>snarl.gate keys.pg>env.gate snarl.env>wave.pos lfo.sin>wave.pos wave.out>mix.i1 sub.sin>mix.i2 mix.out>vcf.in
       snarl.env>vcf.cutoff vcf.lpf>vca.in env.env>vca.cv vca.out>vel.in keys.pvel>vel.cv vel.out>out.l vel.out>scope.ch1 snarl.env>scope.ch2`),
  },
];
