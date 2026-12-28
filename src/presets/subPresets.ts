// Presets built from sub-patches: whole bands whose rack shows only a few modules, each a sub-patch
// holding a part. Each is first written as an ordinary patch, then wrapped part by part with the same
// code that Ctrl+G uses.
import type { Patch } from '../core/types';
import type { Preset } from './index';
import { A_MINOR, build, C_MINOR_PENTA, semi, voice, voiceKnobs, wrap, type M } from '../presetKit';

const OUT: M = ['out', 'audio'];
const SCOPE: M = ['scope', 'scope'];

/**
 * A drum part to wrap: EUCLID on a sixteenth-note clock playing KICK, a SNARE tuned as a clap, and HAT
 * into a MIX. eu sets EUCLID's patterns (Length, Hits and Rotate of channels 1–3).
 */
function drums(clock: string, eu: Record<string, number>, levels: { kick: number; clap: number; hat: number }) {
  return {
    mods: [['eu', 'euclid', eu], ['kick', 'kick', { decay: 0.5 }], ['clap', 'snare', { tune: 230, decay: 0.16, snap: 0.9 }],
      ['hat', 'hat', { decay: 0.05 }], ['dmix', 'mix', { l1: levels.kick, l2: levels.clap, l3: levels.hat, l4: 0, master: 0.9 }]] as M[],
    wires: `${clock}>eu.clk eu.out1>kick.trig eu.out2>clap.trig eu.out3>hat.trig kick.out>dmix.i1 clap.out>dmix.i2 hat.out>dmix.i3`,
    /** Wraps the part into sub-patch DRUMS. */
    wrap: (p: Patch) => wrap(p, ['eu', 'kick', 'clap', 'hat', 'dmix'], 'drums', 'DRUMS',
      [['eu', 'hits1', 'Kicks'], ['eu', 'hits3', 'Hats'], ['eu', 'rot2', 'Clap shift'], ['kick', 'decay', 'Kick decay'], ['clap', 'tune', 'Clap tune'], ['hat', 'decay', 'Hat decay']],
      { Clk: 'Clock' }),
  };
}

/**
 * The sub-patch band: a full band whose rack shows only seven modules. DRUMS, BASS, LEAD and FX are
 * sub-patches; BASS and LEAD each hold a VOICE sub-patch of their own.
 */
function subPatchBand(): Patch {
  const bv = voice('b', 'saw', { freq: -24 }, { cutoff: 380, res: 0.35, cv: 0.4, drive: 0.25 }, { a: 0.003, d: 0.22, s: 0.35, r: 0.12 }, 0.75);
  const lv = voice('l', 'sqr', { pw: 0.3 }, { cutoff: 1400, res: 0.3, cv: 0.35 }, { a: 0.002, d: 0.18, s: 0, r: 0.2 }, 0.5);
  const dr = drums('clock.x4', { len3: 16, hits3: 11 }, { kick: 1, clap: 0.6, hat: 0.35 });
  let p = build(
    [['clock', 'clock', { bpm: 112 }], ...dr.mods,
      ['bt', 'turing', { len: 8, change: 0, range: 1 }], ['bq', 'quant', { ...C_MINOR_PENTA, song: 1 }], ...bv.mods,
      ['lt', 'turing', { len: 16, change: 0.08, range: 1.5 }], ['lq', 'quant', { ...C_MINOR_PENTA, song: 1 }], ...lv.mods,
      ['bus', 'mix', { l1: 0.9, l2: 0.8, l3: 0.6, l4: 0.5, master: 0.8 }], ['echo', 'ddl', { mode: 1, fb: 0.4, mix: 1 }],
      ['plate', 'plate', { dry: 0.9, wet: 0.3, size: 0.55 }], OUT, SCOPE],
    `${dr.wires}
     clock.x2>bt.clk bt.cv>bq.in bq.out>bvco.voct clock.x2>benv.gate ${bv.wires}
     clock.x4>lt.clk lt.cv>lq.in lq.out>lvco.voct lt.gate>lenv.gate ${lv.wires}
     dmix.out>bus.i1 bvca.out>bus.i2 lvca.out>bus.i3 lvca.out>echo.inl clock.x1>echo.sync echo.outl>bus.i4
     bus.out>plate.l plate.l>out.l plate.r>out.r bus.out>scope.ch1 lt.cv>scope.ch2`);
  // Innermost first: each voice, then the parts holding them, then the drums and the effects
  p = wrap(p, bv.ids, 'bvoice', 'VOICE', voiceKnobs('b'), { Saw: 'Out', LPF: 'Out' });
  p = wrap(p, lv.ids, 'lvoice', 'VOICE', voiceKnobs('l'), { LPF: 'Out' });
  p = wrap(p, ['bt', 'bq', 'bvoice'], 'bass', 'BASS',
    [['bt', 'change', 'Change'], ['bt', 'len', 'Length'], ['bvoice', 'k1', 'Cutoff'], ['bvoice', 'k3', 'Decay']], { Clk: 'Clock' });
  p = wrap(p, ['lt', 'lq', 'lvoice'], 'lead', 'LEAD',
    [['lt', 'change', 'Change'], ['lt', 'len', 'Length'], ['lt', 'range', 'Range'], ['lvoice', 'k1', 'Cutoff'], ['lvoice', 'k2', 'Res'], ['lvoice', 'k3', 'Decay']],
    { Clk: 'Clock', CV: 'Melody' });
  p = dr.wrap(p);
  p = wrap(p, ['bus', 'echo', 'plate'], 'fx', 'FX', [['bus', 'l1', 'Drums'], ['bus', 'l2', 'Bass'], ['bus', 'l3', 'Lead'], ['bus', 'l4', 'Echo'],
    ['echo', 'fb', 'Echo FB'], ['plate', 'wet', 'Reverb']], { 'In 1': 'Drums', 'In 2': 'Bass', 'In 3': 'Lead', Sync: 'Clock', Out: 'Mono' });
  return p;
}

/** The chord roots of the song, one bar each, in semitones above C: Am7 Dm7 Em7 Am7, Am7 Dm7 Em7 Em7. */
const ROOTS = [9, 2, 4, 9, 9, 2, 4, 4];
/** The melody over each bar, in eighth notes, in semitones above the chord's root. QUANT keeps it in A minor. */
const TUNE = [7, 10, 12, 14, 12, 10, 7, 3];
/** Which eighth notes of the melody play: the fourth and seventh are held over from the note before. */
const TUNE_PLAYS = [1, 1, 1, 0, 1, 1, 0, 1];
/** The melody's notes as SEQ-3x8 knobs, and its rhythm as its trigger buttons. */
const tuneKnobs = Object.fromEntries([...TUNE.map((n, i) => ['a' + i, semi(n)]), ...TUNE_PLAYS.map((on, i) => ['t' + i, on])]);

/**
 * The sub-patch song: an eight-bar chord progression in A minor that everything follows. CHORDS steps
 * through the roots once a bar and plays them as m7 chords; MELODY plays a written eighth-note tune
 * on top of each root; BELLS improvises a counter-melody around it; BASS plays the roots.
 */
function subPatchSong(): Patch {
  const mv = voice('m', 'saw', { freq: -12 }, { cutoff: 1800, res: 0.25, cv: 0.3 }, { a: 0.004, d: 0.3, s: 0.5, r: 0.35 }, 0.95);
  const bv = voice('b', 'saw', { freq: -24 }, { cutoff: 320, res: 0.3, cv: 0.45, drive: 0.3 }, { a: 0.003, d: 0.2, s: 0.4, r: 0.1 }, 0.5);
  const dr = drums('clock.x4', { hits3: 8, len3: 16 }, { kick: 0.9, clap: 0.45, hat: 0.25 });
  let p = build(
    [['clock', 'clock', { bpm: 96 }], ...dr.mods,
      ['prog', 'seq3', { run: 1, ...Object.fromEntries(ROOTS.map((n, i) => ['a' + i, semi(n)])) }],
      ['pad', 'macro', { model: 6, freq: -12, harm: 0.4, timbre: 0.3, morph: 0.55, decay: 0.92, color: 0.35 }],
      ['mel', 'seq3', { track: 0, run: 1, ...tuneKnobs }], ['madd', 'mix', { l1: 1, l2: 1, l3: 0, l4: 0, master: 1 }], ['mq', 'quant', A_MINOR], ...mv.mods,
      ['ct', 'turing', { track: 0, len: 8, change: 0.05, range: 1 }], ['cadd', 'mix', { l1: 1, l2: 1, l3: 0, l4: 0, master: 1 }], ['cq', 'quant', A_MINOR],
      ['bell', 'macro', { model: 12, freq: 0, harm: 0.35, timbre: 0.6, morph: 0.55 }],
      ...bv.mods,
      ['mixer', 'mix8', { lvl1: 0.8, lvl2: 0.75, lvl3: 0.45, pan3: -0.3, b3: 0.4, lvl4: 0.95, pan4: 0.1, a4: 0.35, b4: 0.3,
        lvl5: 0.4, pan5: 0.45, a5: 0.3, b5: 0.5, master: 0.55 }],
      ['echo', 'ddl', { mode: 1, time: 0.7778, fb: 0.4, mix: 1 }], ['plate', 'plate', { dry: 0, wet: 1, size: 0.6, decay: 0.6 }], OUT, SCOPE],
    `${dr.wires}
     clock.d4>prog.clk clock.reset>prog.reset prog.cv1>pad.voct prog.trig>pad.trig
     clock.x2>mel.clk clock.reset>mel.reset mel.cv1>madd.i1 prog.cv1>madd.i2 madd.out>mq.in mq.out>mvco.voct mel.trig>menv.gate ${mv.wires}
     clock.x1>ct.clk ct.cv>cadd.i1 prog.cv1>cadd.i2 cadd.out>cq.in cq.out>bell.voct ct.gate>bell.trig
     prog.cv1>bvco.voct clock.x2>benv.gate ${bv.wires}
     dmix.out>mixer.l1 bvca.out>mixer.l2 pad.out>mixer.l3 mvca.out>mixer.l4 bell.out>mixer.l5
     clock.x1>echo.sync mixer.sal>echo.inl echo.outl>mixer.ral echo.outr>mixer.rar
     mixer.sbl>plate.l mixer.sbr>plate.r plate.l>mixer.rbl plate.r>mixer.rbr
     mixer.outl>out.l mixer.outr>out.r mixer.outl>scope.ch1 mq.out>scope.ch2`);
  // Innermost first: the voices, then the parts holding them, then the drums and the effects
  p = wrap(p, mv.ids, 'mvoice', 'VOICE', voiceKnobs('m'), { LPF: 'Out' });
  p = wrap(p, ['mel', 'madd', 'mq', 'mvoice'], 'melody', 'MELODY',
    [...TUNE.map((_, i): [string, string, string] => ['mel', 'a' + i, `Note ${i + 1}`]), ['mvoice', 'k1', 'Cutoff'], ['mvoice', 'k3', 'Decay']],
    { Clk: 'Clock', 'In 2': 'Root', '@o1': 'Out', '@o2': 'Notes' });
  p = wrap(p, ['ct', 'cadd', 'cq', 'bell'], 'bells', 'BELLS',
    [['ct', 'change', 'Change'], ['ct', 'len', 'Length'], ['bell', 'harm', 'Metal'], ['bell', 'timbre', 'Bright'], ['bell', 'morph', 'Ring']],
    { Clk: 'Clock', 'In 2': 'Root' });
  p = wrap(p, bv.ids, 'bass', 'BASS', voiceKnobs('b'), { 'V/Oct': 'Root', LPF: 'Out' });
  p = wrap(p, ['prog', 'pad'], 'chords', 'CHORDS',
    [...ROOTS.map((_, i): [string, string, string] => ['prog', 'a' + i, `Bar ${i + 1}`]), ['pad', 'harm', 'Chord'], ['pad', 'timbre', 'Voicing'], ['pad', 'morph', 'Wave'], ['pad', 'decay', 'Ring']],
    { Clk: 'Bar clock', 'CV 1': 'Root' });
  p = dr.wrap(p);
  p = wrap(p, ['mixer', 'echo', 'plate'], 'fx', 'FX',
    [['mixer', 'lvl1', 'Drums'], ['mixer', 'lvl2', 'Bass'], ['mixer', 'lvl3', 'Chords'], ['mixer', 'lvl4', 'Melody'], ['mixer', 'lvl5', 'Bells'],
      ['echo', 'fb', 'Echo FB'], ['mixer', 'retb', 'Reverb'], ['mixer', 'master', 'Master']],
    { '@i1': 'Drums', '@i2': 'Bass', '@i3': 'Chords', '@i4': 'Melody', '@i5': 'Bells', Sync: 'Clock', 'Out L': 'L', 'Out R': 'R' });
  return p;
}

/** Switchyard's chord roots, one bar each, in semitones above C: Am7 Am7 Dm7 Em7 | Dm7 Em7 Am7 Em7. */
const YARD_ROOTS = [9, 9, 2, 4, 2, 4, 9, 4];

/**
 * Switchyard: a 16-bar band piece in A minor that changes section every four bars. DIV turns CLOCK's
 * beat into sixteenths, eighths, bars and four-bar sections. The sections drive SWITCH in Toggle mode:
 * one side picks the hi-hat pattern (eighths, then sixteenths), the other hands the soloist's notes
 * to a bell in one section and a saw lead in the next, so the two trade phrases. ARP holds a MULT that
 * spreads the chord root to four VCOs and a SEQ-SW that steps through them as a minor-chord arpeggio;
 * the same SEQ-SW also sends the beat to the kick and the offbeats to the bass.
 */
function switchyard(): Patch {
  const bv = voice('b', 'saw', { freq: -24, pw: 0.4 }, { cutoff: 300, res: 0.4, cv: 0.5, drive: 0.35 }, { a: 0.002, d: 0.16, s: 0.25, r: 0.08 }, 0.8);
  const lv = voice('l', 'saw', { freq: 12, fine: 0.04 }, { cutoff: 1300, res: 0.35, cv: 0.4 }, { a: 0.006, d: 0.25, s: 0.45, r: 0.3 }, 0.55);
  let p = build(
    [['clock', 'clock', { bpm: 108 }],
      // ×4 sixteenths, ×2 eighths, ÷4 bars, ÷16 four-bar sections
      ['div', 'div', { r1: 11, r2: 9, r3: 5, r4: 0 }],
      // Set to B: the first section gate, as the clock starts, flips it to A
      ['switch', 'switch', { tgl: 1, pick: 1 }],
      ['prog', 'seq3', { run: 1, ...Object.fromEntries(YARD_ROOTS.map((n, i) => ['a' + i, semi(n)])) }],
      ['pad', 'macro', { model: 6, freq: -12, harm: 0.4, timbre: 0.35, morph: 0.5, decay: 0.95, color: 0.3 }],
      ['amult', 'mult'], ['seqsw', 'seqsw', { steps: 4 }],
      // A minor-seventh arpeggio over the root: root, fifth, octave, minor tenth
      ['av1', 'vco', { freq: 0 }], ['av2', 'vco', { freq: 7 }], ['av3', 'vco', { freq: 12 }], ['av4', 'vco', { freq: 15 }],
      ['avcf', 'vcf', { cutoff: 900, res: 0.45, cv: 0.4 }], ['aenv', 'adsr', { a: 0.002, d: 0.12, s: 0.15, r: 0.1 }], ['avca', 'vca', { level: 0.6 }],
      ...bv.mods,
      ['lt', 'turing', { track: 0, len: 16, change: 0.06, range: 1 }], ['ladd', 'mix', { l1: 1, l2: 1, l3: 0, l4: 0, master: 1 }], ['lq', 'quant', A_MINOR],
      ...lv.mods, ['bell', 'macro', { model: 12, freq: 12, harm: 0.3, timbre: 0.55, morph: 0.6 }],
      ['eu', 'euclid', { len1: 16, hits1: 2, rot1: 4, len2: 16, hits2: 3, rot2: 2, len3: 16, hits3: 0 }],
      ['kick', 'kick', { decay: 0.45 }], ['clap', 'snare', { tune: 230, decay: 0.16, snap: 0.9 }], ['hat', 'hat', { decay: 0.045 }],
      ['rim', 'macro', { model: 12, freq: 24, harm: 0.7, timbre: 0.8, morph: 0.15 }],
      ['dmix', 'mix', { l1: 1, l2: 0.6, l3: 0.35, l4: 0.3, master: 0.9 }],
      ['mixer', 'mix8', { lvl1: 0.8, lvl2: 0.75, lvl3: 0.4, b3: 0.5, lvl4: 0.45, pan4: -0.35, a4: 0.35, b4: 0.25,
        lvl5: 0.7, pan5: 0.2, a5: 0.4, b5: 0.35, lvl6: 0.5, pan6: 0.4, a6: 0.3, b6: 0.5, master: 0.55 }],
      ['echo', 'ddl', { mode: 1, time: 0.7778, fb: 0.38, mix: 1 }], ['plate', 'plate', { dry: 0, wet: 1, size: 0.65, decay: 0.6 }], OUT, SCOPE],
    `clock.x1>div.clk clock.reset>div.reset div.o4>switch.sel
     div.o3>prog.clk clock.reset>prog.reset prog.cv1>pad.voct prog.trig>pad.trig
     prog.cv1>amult.ina amult.a1>av1.voct amult.a2>av2.voct amult.a3>av3.voct amult.a4>av4.voct
     div.o1>seqsw.clk clock.reset>seqsw.reset div.o1>seqsw.in div.o1>aenv.gate
     av1.saw>seqsw.i1 av2.saw>seqsw.i2 av3.sqr>seqsw.i3 av4.saw>seqsw.i4
     seqsw.out>avcf.in aenv.env>avcf.cutoff avcf.lpf>avca.in aenv.env>avca.cv
     prog.cv1>bvco.voct seqsw.o3>benv.gate ${bv.wires}
     div.o2>lt.clk lt.cv>ladd.i1 prog.cv1>ladd.i2 ladd.out>lq.in lq.out>lvco.voct lq.out>bell.voct ${lv.wires}
     lt.gate>switch.in switch.oa>bell.trig switch.ob>lenv.gate
     div.o2>switch.a div.o1>switch.b switch.out>hat.trig
     div.o1>eu.clk clock.reset>eu.reset seqsw.o1>kick.trig eu.out1>clap.trig eu.out2>rim.trig
     kick.out>dmix.i1 clap.out>dmix.i2 hat.out>dmix.i3 rim.out>dmix.i4
     dmix.out>mixer.l1 bvca.out>mixer.l2 pad.out>mixer.l3 avca.out>mixer.l4 lvca.out>mixer.l5 bell.out>mixer.l6
     clock.x1>echo.sync mixer.sal>echo.inl echo.outl>mixer.ral echo.outr>mixer.rar
     mixer.sbl>plate.l mixer.sbr>plate.r plate.l>mixer.rbl plate.r>mixer.rbr
     mixer.outl>out.l mixer.outr>out.r mixer.outl>scope.ch1 lq.out>scope.ch2`);
  // Innermost first: the lead's voice, then the parts, then the effects
  p = wrap(p, lv.ids, 'lvoice', 'VOICE', voiceKnobs('l'), { LPF: 'Out' });
  p = wrap(p, ['lt', 'ladd', 'lq', 'lvoice', 'bell'], 'solos', 'SOLOS',
    [['lt', 'change', 'Change'], ['lt', 'len', 'Length'], ['lt', 'range', 'Range'], ['lvoice', 'k1', 'Lead cutoff'], ['lvoice', 'k3', 'Lead decay'],
      ['bell', 'harm', 'Bell metal'], ['bell', 'morph', 'Bell ring']],
    { '@i1': 'Clock', '@i2': 'Root', '@i3': 'Bell', '@i4': 'Lead', '@o1': 'Notes', '@o2': 'Lead', '@o3': 'Bell', '@o4': 'Melody' });
  p = wrap(p, ['prog', 'pad'], 'chords', 'CHORDS',
    [...YARD_ROOTS.map((_, i): [string, string, string] => ['prog', 'a' + i, `Bar ${i + 1}`]), ['pad', 'timbre', 'Voicing'], ['pad', 'morph', 'Wave'], ['pad', 'decay', 'Ring']],
    { Clk: 'Bar clock', 'CV 1': 'Root', Out: 'Chords' });
  p = wrap(p, ['amult', 'seqsw', 'av1', 'av2', 'av3', 'av4', 'avcf', 'aenv', 'avca'], 'arp', 'ARP',
    [['seqsw', 'steps', 'Steps'], ['seqsw', 'rnd', 'Random'], ['avcf', 'cutoff', 'Cutoff'], ['avcf', 'res', 'Res'], ['aenv', 'd', 'Decay'], ['avca', 'level', 'Level']],
    { 'In A': 'Root', 'Out 1': 'Beat', 'Out 3': 'Offbeat', Out: 'Arp' });
  p = wrap(p, bv.ids, 'bass', 'BASS', voiceKnobs('b'), { 'V/Oct': 'Root', LPF: 'Out' });
  p = wrap(p, ['eu', 'kick', 'clap', 'hat', 'rim', 'dmix'], 'drums', 'DRUMS',
    [['eu', 'hits1', 'Claps'], ['eu', 'rot1', 'Clap shift'], ['eu', 'hits2', 'Rims'], ['kick', 'decay', 'Kick decay'], ['clap', 'tune', 'Clap tune'], ['hat', 'decay', 'Hat decay']],
    { Clk: 'Clock', 'HAT Trig': 'Hats', 'KICK Trig': 'Kick' });
  p = wrap(p, ['mixer', 'echo', 'plate'], 'fx', 'FX',
    [['mixer', 'lvl1', 'Drums'], ['mixer', 'lvl2', 'Bass'], ['mixer', 'lvl3', 'Chords'], ['mixer', 'lvl4', 'Arp'], ['mixer', 'lvl5', 'Lead'], ['mixer', 'lvl6', 'Bell'],
      ['echo', 'fb', 'Echo FB'], ['mixer', 'retb', 'Reverb'], ['mixer', 'master', 'Master']],
    { '@i1': 'Drums', '@i2': 'Bass', '@i3': 'Chords', '@i4': 'Arp', '@i5': 'Lead', '@i6': 'Bell', Sync: 'Clock', 'Out L': 'L', 'Out R': 'R' });
  return p;
}

/** The sub-patch presets, in the order the Instrument menu lists them. */
export const SUB_PRESETS: Preset[] = [
  {
    name: 'Sub-patch band', category: 'Bands & grooves',
    desc: 'A whole band in seven modules, made of sub-patches.\n\n' +
      '- **DRUMS**: holds a EUCLID with KICK, clap and HAT.\n- **BASS** and **LEAD**: each hold a TURING looper, a QUANT that keeps to the chords of the song (C minor pentatonic while it has none) and a VOICE sub-patch of their own (VCO, VCF, ADSR, VCA).\n- **FX**: holds the mixer, a synced ping-pong echo on the lead and a PLATE.\n\n' +
      'Each shows only its main knobs. Double-click a sub-patch\'s name to open it and change what is inside; Esc comes back out.\n\n' +
      '**Play:** press **Run** on CLOCK.\n\n' +
      '**Try:**\n- Try **Kicks** and **Hats** on DRUMS.\n- Try **Change** on LEAD to let the melody wander.\n- Try the levels on FX.',
    patch: subPatchBand(),
  },
  {
    name: 'Sub-patch song', category: 'Bands & grooves',
    desc: 'A song in A minor, built from sub-patches.\n\n' +
      '- **CHORDS**: steps through eight bars of Am7, Dm7 and Em7 and plays them on a MACRO chord voice; everything else follows its Root output.\n- **MELODY**: plays a written eighth-note tune over each chord; its Note 1 to 8 knobs are the tune (QUANT keeps every note in A minor).\n- **BELLS**: improvises a slowly changing counter-melody on a MACRO bell.\n- **BASS**: plays the roots.\n- **DRUMS**: keeps a light beat.\n- **FX**: adds a synced echo and reverb.\n\n' +
      'Double-click any part\'s name to open it.\n\n' +
      '**Play:** press **Run** on CLOCK.\n\n' +
      '**Try:**\n- Turn the **Note 1 to 8** knobs on MELODY to write your own tune.\n- Turn the **Bar 1 to 8** knobs on CHORDS to change the progression.',
    patch: subPatchSong(),
  },
  {
    name: 'Switchyard', category: 'Bands & grooves',
    desc: 'A 16-bar band piece in A minor that changes section every four bars, made of sub-patches around the newer utility modules.\n\n' +
      '- **DIV**: turns the beat into sixteenths, eighths, bars and four-bar sections.\n- **SWITCH**: each section flips it (Toggle mode). Its A/B side swaps the hi-hat from eighths to sixteenths, and its In side hands the soloist\'s notes to a bell in one section and a saw lead in the next, so they trade phrases over the same melody.\n- **CHORDS**: steps an eight-bar progression of Am7, Dm7 and Em7.\n- **ARP**: holds a MULT that spreads the chord root to four VCOs, and a SEQ-SW that steps through them as an arpeggio; the same SEQ-SW sends the beat to the kick and the offbeats to BASS.\n- **DRUMS**: adds a EUCLID clap and rim.\n- **FX**: adds a synced echo and plate reverb.\n\n' +
      'Double-click any part\'s name to open it.\n\n' +
      '**Play:** press **Run** on CLOCK.\n\n' +
      '**Try:**\n- Try **Random** on ARP.\n- Try **Change** on SOLOS.\n- Try the **Bar** knobs on CHORDS.',
    patch: switchyard(),
  },
];
