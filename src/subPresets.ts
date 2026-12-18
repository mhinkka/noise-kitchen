// Presets built from sub-patches: whole bands whose rack shows only a few modules, each a sub-patch
// holding a part. Each is first written as an ordinary patch, then wrapped part by part with the same
// code that Ctrl+G uses.
import type { Patch } from './core/types';
import type { Preset } from './presets';
import { A_MINOR, build, C_MINOR_PENTA, semi, voice, voiceKnobs, wrap, type M } from './presetKit';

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
      ['bt', 'turing', { len: 8, change: 0, range: 1 }], ['bq', 'quant', C_MINOR_PENTA], ...bv.mods,
      ['lt', 'turing', { len: 16, change: 0.08, range: 1.5 }], ['lq', 'quant', { ...C_MINOR_PENTA, offset: 0 }], ...lv.mods,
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
      ['mel', 'seq3', { run: 1, ...tuneKnobs }], ['madd', 'mix', { l1: 1, l2: 1, l3: 0, l4: 0, master: 1 }], ['mq', 'quant', A_MINOR], ...mv.mods,
      ['ct', 'turing', { len: 8, change: 0.05, range: 1 }], ['cadd', 'mix', { l1: 1, l2: 1, l3: 0, l4: 0, master: 1 }], ['cq', 'quant', A_MINOR],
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

/** The sub-patch presets, in the order the Instrument menu lists them. */
export const SUB_PRESETS: Preset[] = [
  {
    name: 'Sub-patch band', category: 'Bands & grooves',
    desc: 'A whole band in seven modules, made of sub-patches. Press Run on CLOCK. DRUMS holds a EUCLID with KICK, clap and HAT; BASS and LEAD each hold a TURING looper, a QUANT in C minor pentatonic and a VOICE sub-patch of their own (VCO, VCF, ADSR, VCA); FX holds the mixer, a synced ping-pong echo on the lead and a PLATE. Each shows only its main knobs: try Kicks and Hats on DRUMS, Change on LEAD to let the melody wander, and the levels on FX. Double-click a sub-patch\'s name to open it and change what is inside; Esc comes back out.',
    patch: subPatchBand(),
  },
  {
    name: 'Sub-patch song', category: 'Bands & grooves',
    desc: 'A song in A minor, built from sub-patches. Press Run on CLOCK. CHORDS steps through eight bars of Am7, Dm7 and Em7 and plays them on a MACRO chord voice; everything else follows its Root output. MELODY plays a written eighth-note tune over each chord: its Note 1 to 8 knobs are the tune, so turn them to write your own (QUANT keeps every note in A minor). BELLS improvises a slowly changing counter-melody on a MACRO bell, BASS plays the roots, DRUMS keeps a light beat, and FX adds a synced echo and reverb. The Bar 1 to 8 knobs on CHORDS change the progression. Double-click any part\'s name to open it.',
    patch: subPatchSong(),
  },
];
