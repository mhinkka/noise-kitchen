// Built-in instruments, Sequences & arpeggios: sequences and arpeggios.
import { build } from '../presetKit';
import { KEYS, OUT, SCOPE, MIX0 } from './parts';
import type { Preset } from './index';

/** The built-in instruments in the category Sequences & arpeggios. */
export const SEQUENCES: Preset[] = [
  {
    name: 'Held-chord arpeggio', category: 'Sequences & arpeggios',
    desc: 'Hold a chord and ARP plays its notes one by one, up and down over two octaves, on a bright plucked synth with echoes.\n\n' +
      'The thick cables from KEYS carry every note of the chord to ARP, which sends one note at a time to two detuned VCOs. An ADSR opens the VCF and the VCA for each of them, and DDL-2 sends echoes from side to side.\n\n' +
      '**Play:** hold three or four keys. In a song, write long chords and it plays in time.\n\n' +
      '**Try:**\n- Switch on **Hold** and let go of the keys.\n- Turn **Mode**, **Rate** and **Octaves** on ARP.\n- Turn **Cutoff** while it plays.',
    patch: build(
      [KEYS, ['arp', 'arp', { mode: 2, rate: 3, oct: 2, len: 0.45, bpm: 112 }],
        ['vco1', 'vco'], ['vco2', 'vco', { fine: 0.09 }], ['mix', 'mix', { ...MIX0, l1: 0.55, l2: 0.5 }],
        ['env', 'adsr', { a: 0.002, d: 0.22, s: 0.15, r: 0.2 }], ['vcf', 'vcf', { cutoff: 700, res: 0.35, cv: 0.55 }], ['vca', 'vca'],
        ['echo', 'ddl', { mode: 1, time: 0.65, fb: 0.4, mix: 0.3 }], OUT, SCOPE],
      `keys.pv>arp.pv keys.pg>arp.pg arp.voct>vco1.voct arp.voct>vco2.voct arp.gate>env.gate vco1.saw>mix.i1 vco2.sqr>mix.i2
       mix.out>vcf.in env.env>vcf.cutoff vcf.lpf>vca.in env.env>vca.cv vca.out>echo.inl echo.outl>out.l echo.outr>out.r arp.voct>scope.ch1 vca.out>scope.ch2`),
  },
  {
    name: 'FM bell sequence', category: 'Sequences & arpeggios',
    desc: 'SEQ-8 plays MACRO\'s FM model through its built-in low-pass gate: each step strikes a soft bell that rings into the PLATE reverb.\n\n' +
      '**Play:** press **Run**.\n\n' +
      '**Try:** turn **Timbre** for a brighter strike.',
    patch: build(
      [['seq', 'seq', { bpm: 100, len: 0.3, p0: 12, p1: 19, p2: 15, p3: 22, p4: 12, p5: 24, p6: 19, p7: 17, g0: 1, g1: 1, g2: 1, g3: 1, g4: 1, g5: 0, g6: 1, g7: 1 }],
        ['osc', 'macro', { model: 2, freq: -12, harm: 0.33, timbre: 0.4, morph: 0.15, decay: 0.45, color: 0.7 }],
        ['plate', 'plate', { dry: 0.45, wet: 0.35, size: 0.6, decay: 0.6, predelay: 0.02 }], OUT, SCOPE],
      `seq.voct>osc.voct seq.gate>osc.trig osc.out>plate.l plate.l>out.l plate.r>out.r osc.out>scope.ch1`),
  },
  {
    name: 'Seven-step arp', category: 'Sequences & arpeggios',
    desc: 'A seven-step pattern drifting against the beat.\n\n' +
      'SEQ-3x8 sends pitch to MACRO\'s Wavetable model, CV 2 to its Timbre and CV 3 to its Morph, and Trig pings its low-pass gate. The PLATE reverb adds space.\n\n' +
      '**Play:** press **Run**.',
    patch: build(
      [['seq', 'seq3', { bpm: 104, steps: 7, thru: 1, a0: 0.0, a1: 0.2917, a2: 0.5, a3: 0.625, a4: 0.7917, a5: 0.5833, a6: 0.4167, a7: 0.0, b0: 0.2, b1: 0.5, b2: 0.8, b3: 0.4, b4: 1, b5: 0.6, b6: 0.3, b7: 0, c0: 0.1, c1: 0.3, c2: 0.5, c3: 0.7, c4: 0.9, c5: 0.6, c6: 0.4, c7: 0 }],
        ['osc', 'macro', { model: 5, harm: 0.5, timbre: 0.1, morph: 0, tcv: 1, mcv: 1, decay: 0.45, color: 0.6 }],
        ['plate', 'plate', { dry: 0.55, wet: 0.4, size: 0.6, decay: 0.6, predelay: 0.02 }], OUT, SCOPE],
      `seq.cv1>osc.voct seq.cv2>osc.timbre seq.cv3>osc.morph seq.trig>osc.trig osc.out>plate.l plate.l>out.l plate.r>out.r
       osc.out>scope.ch1 seq.cv2>scope.ch2`),
  },
  {
    name: 'Synced ping-pong', category: 'Sequences & arpeggios',
    desc: 'SEQ-3x8 plays a wavetable arpeggio on MACRO, and its clock drives DDL-2\'s Sync input, so the Ping-pong echoes land on a dotted eighth (÷3, three steps) and bounce between left and right.\n\n' +
      '**Play:** press **Run**.\n\n' +
      '**Try:** turn the **Time** knob to try the other ratios.',
    patch: build(
      [['seq', 'seq3', { bpm: 100, a0: 0.0, a1: 0.2917, a2: 0.5, a3: 0.625, a4: 0.7917, a5: 0.5833, a6: 0.4167, a7: 0.2083, b0: 0.2, b1: 0.5, b2: 0.8, b3: 0.4, b4: 1, b5: 0.6, b6: 0.3, b7: 0.1, c0: 0.1, c1: 0.3, c2: 0.5, c3: 0.7, c4: 0.9, c5: 0.6, c6: 0.4, c7: 0.2 }],
        ['osc', 'macro', { model: 5, harm: 0.5, timbre: 0.1, morph: 0, tcv: 1, mcv: 1, decay: 0.35, color: 0.6 }],
        ['echo', 'ddl', { mode: 1, time: 0.7778, fb: 0.55, mix: 0.4 }], OUT, SCOPE],
      `seq.cv1>osc.voct seq.cv2>osc.timbre seq.cv3>osc.morph seq.trig>osc.trig seq.clk>echo.sync
       osc.out>echo.inl echo.outl>out.l echo.outr>out.r echo.outl>scope.ch1 echo.outr>scope.ch2`),
  },
  {
    name: 'Switched arpeggio', category: 'Sequences & arpeggios',
    desc: 'SEQ-SW plays a chord one note at a time.\n\n' +
      'Four VCOs hold C, E♭, G and B♭, and every eighth note of CLOCK (**×2**) moves the switch on to the next one, so Out walks up the chord. The same gate goes into SEQ-SW In, and the other half sends it to Out 1–4 in step: Out 1 kicks on the first note, Out 3 claps the snare on the third.\n\n' +
      '**Play:** press **Run** on CLOCK.\n\n**On a track:** it runs while a note lasts. TRACK IN’s V/Oct moves the chord with the note, and C4 plays it as written.\n\n' +
      '**Try:**\n- Turn **Random** on for a melody that never repeats.\n- Turn **Steps** down to 3 for a waltz.',
    patch: build(
      [['trk', 'trackin'], ['clock', 'clock', { bpm: 112 }], ['seqsw', 'seqsw'],
        ['vco1', 'vco', { freq: -12 }], ['vco2', 'vco', { freq: -9 }], ['vco3', 'vco', { freq: -5 }], ['vco4', 'vco', { freq: -2 }],
        ['vcf', 'vcf', { cutoff: 700, res: 0.4, cv: 0.45 }], ['env', 'adsr', { a: 0.003, d: 0.22, s: 0.3, r: 0.15 }], ['vca', 'vca', { level: 0.6 }],
        ['kick', 'kick'], ['snare', 'snare'],
        ['mix', 'mix', { l1: 0.7, l2: 0.8, l3: 0.5, l4: 0, master: 0.8 }],
        ['dly', 'delay', { time: 0.4, fit: 1, fb: 0.3, mix: 0.2 }], OUT, SCOPE],
      `trk.voct>vco1.voct trk.voct>vco2.voct trk.voct>vco3.voct trk.voct>vco4.voct clock.x2>seqsw.clk clock.reset>seqsw.reset clock.x2>env.gate clock.x2>seqsw.in
       vco1.saw>seqsw.i1 vco2.saw>seqsw.i2 vco3.saw>seqsw.i3 vco4.saw>seqsw.i4
       seqsw.out>vcf.in env.env>vcf.cutoff vcf.lpf>vca.in env.env>vca.cv vca.out>dly.in
       seqsw.o1>kick.trig seqsw.o3>snare.trig dly.out>mix.i1 kick.out>mix.i2 snare.out>mix.i3 mix.out>out.l
       seqsw.out>scope.ch1 seqsw.o1>scope.ch2`),
  },
  {
    name: 'Staircase arpeggio', category: 'Sequences & arpeggios',
    desc: 'S&H samples a slow LFO triangle instead of noise: a fast clock takes snapshots of the smooth sweep, turning it into a staircase that QUANT plays as rising and falling arpeggios on the chords of the song, or in C major while the song has none. A MACRO wavetable voice is struck on every step. SCOPE shows the smooth wave and its steps.\n\n' +
      '**Try:** turn the slow LFO\'s **Rate** and **Amount** to reshape the arpeggio.',
    patch: build(
      [['sweep', 'lfo', { rate: 0.18, amp: 0.4 }], ['clock', 'lfo', { rate: 7, amp: 1 }], ['sh', 'sh'],
        ['quant', 'quant', { song: 1, n1: 0, n3: 0, n6: 0, n8: 0, n10: 0 }],
        ['osc', 'macro', { model: 5, harm: 0.45, timbre: 0.35, morph: 0.3, decay: 0.35, color: 0.6 }],
        ['plate', 'plate', { dry: 0.5, wet: 0.3, size: 0.55, decay: 0.55 }], OUT, SCOPE],
      `sweep.tri>sh.in1 clock.sqr>sh.trig1 sh.out1>quant.in quant.out>osc.voct clock.sqr>osc.trig
       osc.out>plate.l plate.l>out.l plate.r>out.r sweep.tri>scope.ch1 sh.out1>scope.ch2`),
  },
  {
    name: 'Filter ping melody', category: 'Sequences & arpeggios',
    desc: 'No oscillator at all: SVF\'s Res is set so high that each short trigger from SEQ-3x8 makes the filter ring like a struck marimba bar, and CV 1 into V/Oct sets the pitch of each ring. ATTEN sets how hard the triggers strike.\n\n' +
      '**Play:** press **Run**.\n\n' +
      '**Try:**\n- Turn **Res** for longer or shorter rings.\n- Turn **Cutoff** to transpose.',
    patch: build(
      [['seq', 'seq3', { bpm: 108, a0: 0, a1: 0.2917, a2: 0.5, a3: 0.1667, a4: 0.375, a5: 0.6667, a6: 0.5, a7: 0.2917 }],
        ['atten', 'atten', { att1: 0.25 }], ['svf', 'svf', { cutoff: 261.6, res: 0.955 }],
        ['plate', 'plate', { dry: 0.75, wet: 0.4, size: 0.5, decay: 0.55 }], OUT, SCOPE],
      `seq.trig>atten.in1 atten.out1>svf.in seq.cv1>svf.voct svf.bp>plate.l plate.l>out.l plate.r>out.r
       svf.bp>scope.ch1 seq.trig>scope.ch2`),
  },
  {
    name: 'Kalimba sequence', category: 'Sequences & arpeggios',
    desc: 'SEQ-8 plays the kalimba sample as a melody, in one-shot mode so every note rings out, with a slow LFO filter sweep and echoes.\n\n' +
      '**Play:** press **Run**.',
    patch: build(
      [['seq', 'seq', { bpm: 96, len: 0.3, p0: 0, p1: 7, p2: 12, p3: 7, p4: 3, p5: 10, p6: 15, p7: 10, g0: 1, g1: 1, g2: 1, g3: 0, g4: 1, g5: 1, g6: 1, g7: 1 }],
        ['smp', 'sampler', { mode: 0, level: 0.9 }, 'builtin:kalimba'], ['lfo', 'lfo', { rate: 0.15, amp: 0.6 }],
        ['vcf', 'vcf', { cutoff: 1500, res: 0.25, cv: 0.35 }], ['dly', 'delay', { time: 0.47, fit: 1, fb: 0.5, mix: 0.35 }], OUT, SCOPE],
      `seq.voct>smp.voct seq.gate>smp.gate smp.out>vcf.in lfo.tri>vcf.cutoff vcf.lpf>dly.in dly.out>out.l smp.out>scope.ch1`),
  },
  {
    name: 'Euclidean polymeter', category: 'Sequences & arpeggios',
    desc: 'Three plucked MACRO voices on EUCLID channels of different lengths: 5 hits in 16, 4 in 12 and 3 in 7. Because the lengths differ, the parts slide against each other and the combined pattern takes many bars to repeat.\n\n' +
      '**Play:** press **Run**.\n\n**On a track:** it runs while a note lasts. TRACK IN’s V/Oct moves all three with the note, and C4 plays them as written.',
    patch: build(
      [['trk', 'trackin'], ['euclid', 'euclid', { bpm: 100, len1: 16, hits1: 5, rot1: 0, len2: 12, hits2: 4, rot2: 1, len3: 7, hits3: 3, rot3: 0 }],
        ['low', 'macro', { model: 12, freq: -12, harm: 0.3, timbre: 0.4, morph: 0.5 }], ['mid', 'macro', { model: 12, freq: 7, harm: 0.4, timbre: 0.5, morph: 0.4 }],
        ['high', 'macro', { model: 11, freq: 15, harm: 0.5, timbre: 0.6, morph: 0.5 }],
        ['mixer', 'mix8', { lvl1: 0.75, pan1: -0.3, b1: 0.3, lvl2: 0.55, pan2: 0.45, b2: 0.4, lvl3: 0.45, pan3: -0.1, b3: 0.5, master: 0.6 }],
        ['plate', 'plate', { dry: 0, wet: 1, size: 0.6, decay: 0.6 }], OUT, SCOPE],
      `trk.voct>low.voct trk.voct>mid.voct trk.voct>high.voct euclid.out1>low.trig euclid.out2>mid.trig euclid.out3>high.trig low.out>mixer.l1 mid.out>mixer.l2 high.out>mixer.l3
       mixer.sbl>plate.l mixer.sbr>plate.r plate.l>mixer.rbl plate.r>mixer.rbr mixer.outl>out.l mixer.outr>out.r mixer.outl>scope.ch1`),
  },
  {
    name: 'Bar looper', category: 'Sequences & arpeggios',
    desc: 'Build a track out of loops.\n\n' +
      'CLOCK runs a SEQ-3x8 bass line, and its ÷4 output (once a bar) clocks LOOPER, so every press of Rec waits for the next bar line.\n\n' +
      '**Play:**\n1. Press **Run** on CLOCK.\n2. Press **Rec** on LOOPER, wait a bar or two, and press **Rec** again: the loop closes on the bar and plays.\n3. Now change the sequence or the VCO **Freq**, and press **Rec** to overdub the new part over the old.\n4. Press **Rec** again to stop adding.',
    patch: build(
      [['clock', 'clock', { bpm: 112 }],
        ['seq', 'seq3', { thru: 1, a0: 0, a1: 0.5, a2: 0.25, a3: 0, a4: 0.4167, a5: 0.25, a6: 0.5833, a7: 0.2917 }],
        ['vco', 'vco', { freq: -12, pw: 0.3 }], ['vcf', 'vcf', { cutoff: 700, res: 0.45, cv: 0.4 }], ['env', 'adsr', { a: 0.002, d: 0.2, s: 0.2, r: 0.12 }],
        ['vca', 'vca', { level: 0.55 }], ['loop', 'looper'], ['plate', 'plate', { dry: 0.9, wet: 0.3, size: 0.5 }], OUT, SCOPE],
      `clock.x4>seq.clk clock.reset>seq.reset clock.run>seq.run clock.d4>loop.clk seq.cv1>vco.voct seq.trig>env.gate vco.sqr>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff
       vca.out>loop.l loop.outl>plate.l loop.outr>plate.r plate.l>out.l plate.r>out.r loop.outl>scope.ch1 clock.d4>scope.ch2`),
  },
  {
    name: 'Timed loop canon', category: 'Sequences & arpeggios',
    desc: 'LOOPER on autopilot: the patch records, replays and overdubs by itself, in two-bar sections.\n\n' +
      'The second SEQ-3x8 steps once every two bars (CLOCK ÷8): its row 2 switches the live voice on and off through the second VCA, and its row 1 transposes the riff. The same ÷8 gate presses LOOPER Rec. Bars 1–2 record the riff, bars 3–4 replay it alone, bars 5–6 add the riff a fourth higher, 7–8 replay both, then a fifth and an octave join in. Fade lets the oldest layers die away, so the canon keeps changing.\n\n' +
      '**Play:** press **Run** on CLOCK.\n\n' +
      '**Try:** turn the knobs of the second SEQ-3x8 to change the plan.',
    patch: build(
      [['clock', 'clock', { bpm: 116 }],
        ['seq', 'seq3', { track: 0, thru: 0, a0: 0, a1: 0.2917, a2: 0.5, a3: 0.2917, a4: 0.4167, a5: 0.2917, a6: 0.125, a7: 0.2917 }],
        ['song', 'seq3', { range: 0, snap: 1, a0: 0, a1: 0, a2: 0.04167, a3: 0.04167, a4: 0.05833, a5: 0.05833, a6: 0.1, a7: 0.1,
          b0: 1, b1: 0, b2: 1, b3: 0, b4: 1, b5: 0, b6: 1, b7: 0 }],
        ['add', 'mix', { ...MIX0, l1: 1, l2: 1, master: 1 }],
        ['vco', 'vco', { pw: 0.35 }], ['vcf', 'vcf', { cutoff: 1600, res: 0.3, cv: 0.35 }], ['env', 'adsr', { a: 0.002, d: 0.22, s: 0, r: 0.15 }],
        ['vca', 'vca', { level: 0.32 }], ['mute', 'vca'], ['loop', 'looper', { fade: 0.7 }], ['plate', 'plate', { dry: 0.85, wet: 0.35, size: 0.6 }], OUT, SCOPE],
      `clock.x4>seq.clk clock.reset>seq.reset clock.run>seq.run clock.d8>song.clk clock.reset>song.reset clock.run>song.run clock.d8>loop.rec
       seq.cv1>add.i1 song.cv1>add.i2 add.out>vco.voct seq.trig>env.gate vco.sqr>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff
       vca.out>mute.in song.cv2>mute.cv mute.out>loop.l loop.outl>plate.l loop.outr>plate.r plate.l>out.l plate.r>out.r
       loop.outl>scope.ch1 song.cv2>scope.ch2`),
  },
  {
    name: 'Wave sequence', category: 'Sequences & arpeggios',
    desc: 'A new tone on every step: SEQ-3x8 plays a melody with its first row and picks a place in WAVE’s Sync sweep wavetable with its second. **Blend** is off, so the tone jumps from wave to wave, as in the first wavetable synths.\n\n' +
      '**Play:** press **Run**.\n\n' +
      '**Try:**\n- Turn the knobs of the second row.\n- Choose another wavetable while it plays.\n- Switch **Blend** on and patch an LFO into **Pos** too.',
    patch: build(
      [['seq', 'seq3', { bpm: 112, range: 0, a0: 0.00000, a1: 0.05833, a2: 0.10000, a3: 0.12500, a4: 0.08333, a5: 0.05833, a6: 0.02500, a7: 0.08333, b0: 0.05, b1: 0.35, b2: 0.6, b3: 0.9, b4: 0.2, b5: 0.75, b6: 0.45, b7: 1 }], ['wave', 'wave', { freq: -12, pcv: 1, smooth: 0 }, { built: 'sync' }], ['env', 'adsr', { a: 0.002, d: 0.25, s: 0.2, r: 0.15 }], ['vca', 'vca'],
        ['echo', 'ddl', { mode: 1, time: 0.65, fb: 0.4, mix: 0.3 }], OUT, SCOPE],
      `seq.cv1>wave.voct seq.cv2>wave.pos seq.trig>env.gate wave.out>vca.in env.env>vca.cv vca.out>echo.inl echo.outl>out.l echo.outr>out.r seq.cv2>scope.ch1 vca.out>scope.ch2`),
  },
];
