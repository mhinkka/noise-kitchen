// Built-in instruments, Bands & grooves: whole bands and grooves: drums, bass and chords playing together.
import { build } from '../presetKit';
import { OUT, SCOPE, MIX0 } from './parts';
import type { Preset } from './index';

/** The built-in instruments in the category Bands & grooves. */
export const BANDS: Preset[] = [
  {
    name: 'House band', category: 'Bands & grooves',
    desc: 'Drums, bass and chords from two chained SEQ-3x8s.\n\n' +
      '- **FIRST SEQ-3x8**: plays a house beat (KICK on steps 1 and 5, a SNARE tuned as a clap on 5, open HAT on the off-beats) and a bass line. Its Reset output, once per pattern, clocks the second.\n- **SECOND SEQ-3x8**: steps through Am7, Dm7 and Em7 on a MACRO Chord voice. Its CV 1 is also added to the bass line in a MIX, so the bass follows the chords.\n- **MIX-8**: everything meets here, with a synced DDL-2 ping-pong on send A and PLATE on send B.\n\n' +
      'Two NEW ROW strips give the drums, the bass and chords, and the mixer a row each, and an INDENT moves the mixer to the right.\n\n' +
      '**Play:** press **Run** on the first SEQ-3x8: it starts the second one too.',
    patch: build(
      [['drums', 'seq3', { track: 0, bpm: 122, a0: 0, a1: 0, a2: 0.5, a3: 0, a4: 0.2917, a5: 0, a6: 0.4167, a7: 0.5, t0: 0, t1: 0, t2: 1, t3: 0, t4: 0, t5: 0, t6: 1, t7: 0 }],
        ['chords', 'seq3', { a0: 0.375, a1: 0.375, a2: 0.0833, a3: 0.0833, a4: 0.1667, a5: 0.1667, a6: 0.0833, a7: 0.0833 }],
        ['kick', 'kick'],
        ['clap', 'snare', { tune: 230, decay: 0.16, snap: 0.95 }],
        ['hat', 'hat', { decay: 0.25 }],
        ['row2', 'newrow'],
        ['root', 'mix', { ...MIX0, l1: 1, l2: 1, master: 1 }], ['bass', 'vco', { freq: -36 }],
        ['bassf', 'vcf', { cutoff: 160, res: 0.45, cv: 0.35, drive: 0.3 }], ['bassenv', 'adsr', { a: 0.002, d: 0.16, s: 0.2, r: 0.06 }], ['bassamp', 'vca'],
        ['keys', 'macro', { model: 6, freq: -12, harm: 0.4, timbre: 0.35, morph: 0.4, decay: 0.8, color: 0.5 }],
        ['row3', 'newrow'], ['in3', 'indent', { width: 12 }],
        ['mixer', 'mix8', { lvl1: 0.9, lvl2: 0.6, pan2: 0.1, a2: 0.15, b2: 0.35, lvl3: 0.5, pan3: 0.4, lvl4: 0.6, lvl5: 0.85, pan5: -0.2, a5: 0.35, b5: 0.45, master: 0.5 }],
        ['echo', 'ddl', { mode: 1, time: 0.7778, fb: 0.45, mix: 1 }], ['plate', 'plate', { dry: 0, wet: 1, size: 0.55, decay: 0.55 }], OUT, SCOPE],
      `drums.run>chords.run drums.reset>chords.clk
       drums.s0>kick.trig drums.s4>kick.trig drums.s4>clap.trig drums.trig>hat.trig
       drums.cv1>root.i1 chords.cv1>root.i2 root.out>bass.voct drums.clk>bassenv.gate bass.saw>bassf.in bassf.lpf>bassamp.in
       bassenv.env>bassamp.cv bassenv.env>bassf.cutoff
       chords.cv1>keys.voct chords.trig>keys.trig
       kick.out>mixer.l1 clap.out>mixer.l2 hat.out>mixer.l3 bassamp.out>mixer.l4 keys.out>mixer.l5
       drums.clk>echo.sync mixer.sal>echo.inl echo.outl>mixer.ral echo.outr>mixer.rar
       mixer.sbl>plate.l mixer.sbr>plate.r plate.l>mixer.rbl plate.r>mixer.rbr
       mixer.outl>out.l mixer.outr>out.r mixer.outl>scope.ch1 mixer.outr>scope.ch2`),
  },
  {
    name: 'Beat repeat', category: 'Bands & grooves',
    desc: 'A plucked MACRO string line with a kick, through DDL-2 synced to the SEQ-3x8 clock at ×2 (a 32nd note).\n\n' +
      'The gate outputs of steps 7 and 8 hold DDL-2\'s Loop input and, through Mix CV, turn it fully wet, so at the end of every pattern the last fragment repeats as a stutter roll, like a beat-repeat effect.\n\n' +
      '**Play:** press **Run**.\n\n' +
      '**Try:**\n- Set other ratios with DDL-2\'s **Time** knob.\n- Move the Loop cables to other steps.',
    patch: build(
      [['seq', 'seq3', { bpm: 112, a0: 0.5, a1: 0.2917, a2: 0.4167, a3: 0.625, a4: 0.5, a5: 0.7917, a6: 0.4167, a7: 0.2917 }],
        ['osc', 'macro', { model: 11, harm: 0.2, timbre: 0.55, morph: 0.55 }], ['kick', 'kick'],
        ['mix', 'mix', { ...MIX0, l1: 0.75, l2: 0.8 }],
        ['echo', 'ddl', { mode: 2, time: 0.4444, fb: 0.25, mix: 0.35, mixa: 0.65 }],
        ['plate', 'plate', { dry: 0.85, wet: 0.25, size: 0.4, decay: 0.45 }], OUT, SCOPE],
      `seq.cv1>osc.voct seq.trig>osc.trig seq.s0>kick.trig seq.s4>kick.trig osc.out>mix.i1 kick.out>mix.i2
       mix.out>echo.inl seq.clk>echo.sync seq.s6>echo.loop seq.s7>echo.loop seq.s6>echo.mix seq.s7>echo.mix
       echo.outl>plate.l plate.l>out.l plate.r>out.r echo.outl>scope.ch1 seq.s6>scope.ch2`),
  },
  {
    name: 'Mixed band', category: 'Bands & grooves',
    desc: 'A small band on MIX-8: SEQ-3x8 plays KICK, SNARE and HAT and a bass line, each on its own channel, panned apart.\n\n' +
      'Send A feeds a DELAY and send B a PLATE reverb, shared by the channels through their Aux knobs.\n\n' +
      '**Play:** press **Run** on SEQ-3x8.\n\n' +
      '**Try:** **Mute**, **Solo** and the **Aux** knobs.',
    patch: build(
      [['seq', 'seq3', { bpm: 112, a0: 0.0, a1: 0.0, a2: 0.5, a3: 0.0, a4: 0.0, a5: 0.4167, a6: 0.5, a7: 0.2917, b0: 0.9, b1: 0.3, b2: 0.6, b3: 0.3, b4: 0.8, b5: 0.3, b6: 0.7, b7: 0.4, t0: 1, t1: 1, t2: 1, t3: 1, t4: 1, t5: 1, t6: 1, t7: 1 }],
        ['kick', 'kick'], ['snare', 'snare'],
        ['hat', 'hat', { decay: 0.05 }],
        ['vco', 'vco', { freq: -24 }], ['vcf', 'vcf', { cutoff: 180, res: 0.4, cv: 0.35 }], ['env', 'adsr', { a: 0.002, d: 0.14, s: 0.2, r: 0.06 }], ['vca', 'vca'],
        ['mixer', 'mix8', { lvl1: 0.9, lvl2: 0.7, pan2: 0.15, b2: 0.35, lvl3: 0.45, pan3: 0.45, a3: 0.3, lvl4: 0.8, pan4: -0.1, a4: 0.2, b4: 0.15, master: 0.45 }],
        ['dly', 'delay', { time: 0.4, fit: 1, fb: 0.4, mix: 1 }], ['plate', 'plate', { dry: 0, wet: 1, size: 0.5, decay: 0.55 }], OUT, SCOPE],
      `seq.s0>kick.trig seq.s4>kick.trig seq.s2>snare.trig seq.s6>snare.trig seq.trig>hat.trig
       seq.cv1>vco.voct seq.cv2>vcf.cutoff seq.clk>env.gate vco.saw>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff
       kick.out>mixer.l1 snare.out>mixer.l2 hat.out>mixer.l3 vca.out>mixer.l4
       mixer.sal>dly.in dly.out>mixer.ral mixer.sbl>plate.l mixer.sbr>plate.r plate.l>mixer.rbl plate.r>mixer.rbr
       mixer.outl>out.l mixer.outr>out.r mixer.outl>scope.ch1 mixer.outr>scope.ch2`),
  },
  {
    name: 'Clocked band', category: 'Bands & grooves',
    desc: 'One CLOCK drives everything in step.\n\n' +
      '- **BASS**: ×4 clocks a SEQ-3x8 bass line.\n- **LEAD**: ×2 clocks a second SEQ-3x8 that plays a lead at half the speed.\n- **KICK**: ×1 strikes the kick and syncs the DDL-2 echo.\n- **SNARE**: the bass sequencer\'s step 5 plays the snare.\n\n' +
      'CLOCK\'s Reset and Run outputs start both sequencers on step 1 with it.\n\n' +
      '**Play:** press **Run** on CLOCK only.\n\n' +
      '**Try:** turn its **Tempo**.',
    patch: build(
      [['clock', 'clock', { bpm: 112 }],
        ['bassseq', 'seq3', { thru: 1, a0: 0, a1: 0, a2: 0.5, a3: 0, a4: 0.25, a5: 0, a6: 0.4167, a7: 0.2917 }],
        ['leadseq', 'seq3', { a0: 0.5, a1: 0.625, a2: 0.7917, a3: 0.625, a4: 0.875, a5: 0.7917, a6: 0.625, a7: 0.5833, t3: 0, t7: 0 }],
        ['kick', 'kick'], ['snare', 'snare'],
        ['bass', 'vco', { freq: -24 }], ['bassf', 'vcf', { cutoff: 220, res: 0.4, cv: 0.35 }], ['env', 'adsr', { a: 0.002, d: 0.15, s: 0.3, r: 0.06 }], ['vca', 'vca'],
        ['lead', 'macro', { model: 0, freq: -12, harm: 0.25, timbre: 0.4, morph: 0.6, decay: 0.45, color: 0.6 }],
        ['mix', 'mix', { l1: 0.9, l2: 0.6, l3: 0.7, l4: 0.45, master: 0.65 }],
        ['echo', 'ddl', { mode: 0, time: 0.6667, tr: -0.05, fb: 0.35, mix: 0.3 }], OUT, SCOPE],
      `clock.x4>bassseq.clk clock.x2>leadseq.clk clock.reset>bassseq.reset clock.reset>leadseq.reset
       clock.run>bassseq.run clock.run>leadseq.run clock.x1>kick.trig bassseq.s4>snare.trig
       bassseq.cv1>bass.voct bass.saw>bassf.in bassf.lpf>vca.in bassseq.trig>env.gate env.env>vca.cv env.env>bassf.cutoff
       leadseq.cv1>lead.voct leadseq.trig>lead.trig
       kick.out>mix.i1 snare.out>mix.i2 vca.out>mix.i3 lead.out>mix.i4 mix.out>echo.inl clock.x1>echo.sync
       echo.outl>out.l echo.outr>out.r clock.x4>scope.ch1 clock.x1>scope.ch2`),
  },
  {
    name: 'Ducking pad', category: 'Bands & grooves',
    desc: 'FOLLOW listens to the kick drum, and its Inv output, which drops when the kick is loud, drives the pad\'s VCA, so the pad ducks on every beat and swells back.\n\n' +
      'EUCLID plays the kick (4 hits in 16) and an off-beat hi-hat.\n\n' +
      '**Play:** hold a key or a chord: the beat and the pad run while it is down. On a track they run while a note lasts.\n\n' +
      '**Try:**\n- turn **Release** on FOLLOW to set how fast the pad comes back\n- press **Run** on EUCLID for a beat that goes on between the notes',
    patch: build(
      [['trk', 'trackin'], ['euclid', 'euclid', { bpm: 118, len1: 16, hits1: 4, rot1: 0, hits2: 0, len3: 16, hits3: 4, rot3: 2 }],
        ['kick', 'kick'], ['hat', 'hat', { decay: 0.25 }],
        ['vco1', 'vco', { freq: -12 }], ['vco2', 'vco', { freq: -12, fine: 0.12 }], ['pmix', 'mix', { ...MIX0, poly: 1, l1: 0.6, l2: 0.6 }],
        ['vcf', 'vcf', { cutoff: 900, res: 0.2 }], ['env', 'adsr', { a: 0.06, d: 0.2, s: 1, r: 0.35 }], ['held', 'vca'], ['vca', 'vca'], ['follow', 'follow', { gain: 0.8, att: 0.002, rel: 0.12 }],
        ['mix', 'mix', { ...MIX0, l1: 0.85, l2: 0.35, l3: 0.7, master: 0.7 }], OUT, SCOPE],
      `euclid.out1>kick.trig euclid.out3>hat.trig kick.out>follow.in follow.inv>vca.cv
       trk.pv>vco1.voct trk.pv>vco2.voct trk.pg>env.gate vco1.saw>pmix.i1 vco2.saw>pmix.i2 pmix.out>vcf.in vcf.lpf>held.in env.env>held.cv held.out>vca.in
       kick.out>mix.i1 hat.out>mix.i2 vca.out>mix.i3 mix.out>out.l mix.out>scope.ch1 follow.env>scope.ch2`),
  },
  {
    name: 'Pumping sidechain', category: 'Bands & grooves',
    desc: 'The pumping sound of dance music.\n\n' +
      'A held MACRO chord goes through COMP, and KICK is patched into COMP\'s Sidechain, so the chord ducks on every kick and swells back before the next. The GR meter shows how far COMP turns the chord down.\n\n' +
      '**Play:** press **Run** on EUCLID.\n\n**On a track:** it runs while a note lasts. TRACK IN’s V/Oct moves the chord with the note, and C4 plays it as written.\n\n' +
      '**Try:** turn **Release** to change the swing of the pump.',
    patch: build(
      [['trk', 'trackin'], ['euclid', 'euclid', { bpm: 124, len1: 16, hits1: 4, rot1: 0, hits2: 0, len3: 16, hits3: 4, rot3: 2 }],
        ['kick', 'kick'], ['hat', 'hat', { decay: 0.25 }],
        ['chord', 'macro', { model: 6, freq: -12, harm: 0.4, timbre: 0.45, morph: 0.4 }],
        ['comp', 'comp', { thresh: -16, ratio: 8, att: 0.002, rel: 0.18 }], ['mix', 'mix', { ...MIX0, l1: 0.85, l2: 0.35, l3: 0.7, master: 0.7 }], OUT, SCOPE],
      `trk.voct>chord.voct euclid.out1>kick.trig euclid.out3>hat.trig chord.out>comp.l kick.out>comp.sc
       kick.out>mix.i1 hat.out>mix.i2 comp.outl>mix.i3 mix.out>out.l mix.out>scope.ch1 comp.gr>scope.ch2`),
  },
];
