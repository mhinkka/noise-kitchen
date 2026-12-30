// Built-in instruments, Keys & plucks: keys and plucked sounds.
import { build } from '../presetKit';
import { KEYS, KEYS8, OUT, SCOPE, midiKeys, touch } from './parts';
import type { Preset } from './index';

/** The built-in instruments in the category Keys & plucks. */
export const KEYS_PLUCKS: Preset[] = [
  {
    name: 'Plucked string', category: 'Keys & plucks', gm: 47,
    desc: 'Harp-like pluck: a bright saw that the envelope closes quickly, with no sustain and a short echo.\n\nIt plays chords of up to eight notes, and harder notes are louder: KEYS sends every voice’s velocity to the last VCA.',
    patch: build(
      [KEYS8, ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 180, res: 0.3, cv: 0.7 }], ['env', 'adsr', { a: 0.001, d: 0.7, s: 0, r: 0.7 }],
        ['vca', 'vca'], touch(0.75), ['dly', 'delay', { time: 0.3, fb: 0.3, mix: 0.25 }], OUT, SCOPE],
      `keys.pv>vco.voct vco.saw>vcf.in vcf.lpf>vca.in vca.out>vel.in keys.pvel>vel.cv vel.out>dly.in dly.out>out.l keys.pg>env.gate
       env.env>vca.cv env.env>vcf.cutoff vel.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Drawbar organ', category: 'Keys & plucks', gm: 17,
    desc: 'Three sine oscillators at the fundamental, octave and twelfth with a touch of square, gated on and off like an organ. It plays chords.\n\nThe three small VCAs are its drawbars: each sets how loud one of the higher tones is in every voice.\n\n**Try:** turn their **Level** knobs for other organ sounds.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { freq: 12 }], ['vco3', 'vco', { freq: 19.02 }],
        ['edge', 'vca', { level: 0.15 }], ['oct', 'vca', { level: 0.69 }], ['fifth', 'vca', { level: 0.44 }], ['env', 'adsr', { a: 0.005, d: 0.05, s: 1, r: 0.06 }],
        ['vca', 'vca'], touch(0.26), ['dly', 'delay', { time: 0.12, fb: 0.15, mix: 0.12 }], OUT, SCOPE],
      `keys.pv>vco1.voct keys.pv>vco2.voct keys.pv>vco3.voct vco1.sin>vca.in vco1.sqr>edge.in edge.out>vca.in vco2.sin>oct.in oct.out>vca.in
       vco3.sin>fifth.in fifth.out>vca.in vca.out>vel.in keys.pvel>vel.cv vel.out>dly.in dly.out>out.l keys.pg>env.gate env.env>vca.cv vel.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Electric bell', category: 'Keys & plucks', gm: 99,
    desc: 'FM tone: a sine modulator at a 3.5 ratio bends a sine carrier into a metallic bell that rings out. It plays chords, and harder notes are louder.',
    patch: build(
      [KEYS8, ['mod', 'vco', { freq: 21.69 }], ['car', 'vco', { fm: 0.3 }], ['env', 'adsr', { a: 0.002, d: 2, s: 0, r: 1.5 }],
        ['vca', 'vca'], touch(0.69), ['dly', 'delay', { time: 0.45, fb: 0.35, mix: 0.25 }], OUT, SCOPE],
      `keys.pv>mod.voct keys.pv>car.voct mod.sin>car.fm car.sin>vca.in vca.out>vel.in keys.pvel>vel.cv vel.out>dly.in dly.out>out.l
       keys.pg>env.gate env.env>vca.cv vel.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Macro pluck', category: 'Keys & plucks', gm: 26,
    desc: 'MACRO\'s String model: every key plucks a string, with a little stiffness for a metallic edge and a stereo echo from the two outputs.\n\nIt plays chords: the thick cables from KEYS run four strings at once. Each of the last two VCAs makes harder notes louder on its side.\n\n' +
      '**Try:** turn **Morph** to set how long it rings.',
    patch: build(
      [KEYS, ['osc', 'macro', { model: 11, harm: 0.15, timbre: 0.55, morph: 0.75 }],
        touch(2), ['velr', 'vca', { level: 2 }], ['dlyl', 'delay', { time: 0.28, fb: 0.35, mix: 0.3 }], ['dlyr', 'delay', { time: 0.42, fb: 0.35, mix: 0.3 }], OUT, SCOPE],
      `keys.pv>osc.voct keys.pg>osc.trig osc.out>vel.in osc.aux>velr.in keys.pvel>vel.cv keys.pvel>velr.cv vel.out>dlyl.in velr.out>dlyr.in
       dlyl.out>out.l dlyr.out>out.r vel.out>scope.ch1`),
  },
  {
    name: 'Ring bell', category: 'Keys & plucks', gm: 15,
    desc: 'Two sine waves multiplied: RING outputs only their sum and difference frequencies, which do not fit the harmonic series, so a plain pair of sines becomes a clangorous bell.\n\n' +
      'Both oscillators follow the keyboard; an ADSR with a long decay strikes it. Every key has a bell of its own, so chords ring on together.\n\n' +
      '**Try:** turn VCO 2 **Freq** for other metals.',
    patch: build(
      [KEYS8, ['car', 'vco'], ['mod', 'vco', { freq: 7.37 }], ['ring', 'ring'],
        ['env', 'adsr', { a: 0.002, d: 1.8, s: 0, r: 1.5 }], ['vca', 'vca'], touch(0.75),
        ['plate', 'plate', { dry: 0.75, wet: 0.4, size: 0.6, decay: 0.6 }], OUT, SCOPE],
      `keys.pv>car.voct keys.pv>mod.voct car.sin>ring.a mod.sin>ring.b ring.out>vca.in keys.pg>env.gate env.env>vca.cv
       vca.out>vel.in keys.pvel>vel.cv vel.out>plate.l plate.l>out.l plate.r>out.r vel.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Tremolo keys', category: 'Keys & plucks', gm: 5,
    desc: 'RING as a VCA for a slow wave: an LFO at B with Mix at 50% makes the volume of an electric-piano-like voice pulse up and down, a classic tremolo. The keys play chords; the tremolo, after the echo, moves them all together.\n\n' +
      '**Try:**\n- Turn **Mix** for a deeper effect.\n- Turn the LFO **Rate** for its speed.',
    patch: build(
      [KEYS, ['vco1', 'vco'], ['vco2', 'vco', { freq: 12 }], ['tine', 'vca', { level: 0.36 }],
        ['vcf', 'vcf', { cutoff: 1500, res: 0.1, cv: 0.3 }], ['env', 'adsr', { a: 0.003, d: 1.2, s: 0.4, r: 0.5 }], ['vca', 'vca'], touch(0.53),
        ['dly', 'delay', { time: 0.3, fb: 0.2, mix: 0.15 }], ['lfo', 'lfo', { rate: 5, amp: 1 }], ['ring', 'ring', { mix: 0.5 }], OUT, SCOPE],
      `keys.pv>vco1.voct keys.pv>vco2.voct vco1.tri>vcf.in vco2.sin>tine.in tine.out>vcf.in vcf.lpf>vca.in keys.pg>env.gate
       env.env>vca.cv env.env>vcf.cutoff vca.out>vel.in keys.pvel>vel.cv vel.out>dly.in dly.out>ring.a lfo.sin>ring.b ring.out>out.l ring.out>scope.ch1 lfo.sin>scope.ch2`),
  },
  {
    name: 'Sampled piano', category: 'Keys & plucks', gm: 1,
    desc: 'The built-in piano sample played across the keyboard by V/Oct, with a gentle release and a little room echo.\n\nIt plays chords of up to eight notes, and harder notes are louder.',
    patch: build(
      [KEYS8, ['smp', 'sampler', { rel: 0.35, level: 0.85 }, 'builtin:piano'], touch(0.88), ['dly', 'delay', { time: 0.22, fb: 0.2, mix: 0.14 }], OUT, SCOPE],
      `keys.pv>smp.voct keys.pg>smp.gate smp.out>vel.in keys.pvel>vel.cv vel.out>dly.in dly.out>out.l vel.out>scope.ch1`),
  },
  {
    name: 'Rise-fall pluck', category: 'Keys & plucks',
    desc: 'FUNC as an envelope.\n\n' +
      'Each key triggers channel 1, which rises in 2 ms and falls in 0.6 s on an exponential curve. That one shape opens both the VCA and the filter.\n\n' +
      '**Try:**\n- Turn **Rise** for a softer attack.\n- Turn **Fall** for the length of the note.\n- Turn **Curve** from Log to Exp to hear the shape change.',
    patch: build(
      [KEYS, ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 200, res: 0.35, cv: 0.6 }], ['func', 'func', { rise1: 0.002, fall1: 0.6, curve1: 0.7 }],
        ['vca', 'vca', { level: 0.8 }], ['dly', 'delay', { time: 0.3, fb: 0.3, mix: 0.2 }], OUT, SCOPE],
      `keys.pv>vco.voct vco.saw>vcf.in vcf.lpf>vca.in vca.out>dly.in dly.out>out.l keys.pg>func.trig1
       func.out1>vca.cv func.out1>vcf.cutoff vca.out>scope.ch1 func.out1>scope.ch2`),
  },
  {
    name: 'West coast pluck', category: 'Keys & plucks',
    desc: 'West-coast style: a plain triangle goes through FOLD, and the envelope drives both the amount of folding and the VCA. Each note starts bright and metallic and softens as it dies away, without any filter.\n\n' +
      '**Try:**\n- Turn FOLD\'s **Fold** and **CV amount**.\n- Try **Bias** for a reedier tone.',
    patch: build(
      [KEYS, ['vco', 'vco'], ['fold', 'fold', { fold: 0.1, cvamt: 0.6 }], ['env', 'adsr', { a: 0.002, d: 0.6, s: 0.1, r: 0.5 }], ['vca', 'vca', { level: 0.55 }],
        ['dly', 'delay', { time: 0.33, fb: 0.3, mix: 0.2 }], OUT, SCOPE],
      `keys.pv>vco.voct vco.tri>fold.in env.env>fold.cv fold.out>vca.in env.env>vca.cv keys.pg>env.gate
       vca.out>dly.in dly.out>out.l vca.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Phaser keys', category: 'Keys & plucks', gm: 6,
    desc: 'An FM electric-piano-like tone from MACRO, swirling through CHORUS in Phaser mode, the classic sound of 1970s keyboards.\n\n' +
      '**Play:** play chords and slow phrases.',
    patch: build(
      [KEYS, ['ep', 'macro', { model: 2, harm: 0.15, timbre: 0.3, morph: 0, decay: 0.7, color: 0.4 }], touch(0.63),
        ['chorus', 'chorus', { mode: 2, rate: 0.3, depth: 0.7, fb: 0.5, mix: 0.5 }], OUT, SCOPE],
      `keys.pv>ep.voct keys.pg>ep.trig ep.out>vel.in keys.pvel>vel.cv vel.out>chorus.l chorus.outl>out.l chorus.outr>out.r chorus.outl>scope.ch1`),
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
    name: 'Lute keys', category: 'Keys & plucks', gm: 7,
    desc: 'A plucked keyboard with four voices on poly cables, somewhere between a harpsichord and a lute.\n\n' +
      '**Try:**\n- turn **Cutoff** up for a brighter sound\n- turn **Decay** on ADSR for shorter or longer notes',
    patch: build(
      [KEYS, ['vco', 'vco', { pw: 0.25 }], ['vcf', 'vcf', { cutoff: 700, res: 0.15, cv: 0.45 }], ['env', 'adsr', { a: 0.002, d: 1.6, s: 0.08, r: 0.45 }],
        ['vca', 'vca', { level: 0.6 }], touch(), ['chorus', 'chorus', { mix: 0.25 }], ['plate', 'plate', { dry: 0.9, wet: 0.35, size: 0.6, decay: 0.55 }], OUT, SCOPE],
      `keys.pv>vco.voct keys.pg>env.gate vco.tri>vcf.in vco.sqr>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff
       vca.out>vel.in keys.pvel>vel.cv vel.out>chorus.l chorus.outl>plate.l chorus.outr>plate.r plate.l>out.l plate.r>out.r keys.pv>scope.ch1 vel.out>scope.ch2`),
  },
  {
    name: 'House stabs', category: 'Keys & plucks',
    desc: 'Short chords with an echo: four voices on poly cables, closed quickly by the filter.\n\n' +
      '**Try:**\n- turn **Decay** on ADSR up for longer chords\n- set **Time** on DELAY to your tempo: it is a dotted eighth note at 124 bpm',
    patch: build(
      [KEYS, ['vco', 'vco', { pw: 0.4 }], ['vcf', 'vcf', { cutoff: 600, res: 0.25, cv: 0.45 }], ['env', 'adsr', { a: 0.002, d: 0.22, s: 0.1, r: 0.18 }],
        ['vca', 'vca', { level: 0.5 }], ['dly', 'delay', { time: 0.363, fb: 0.35, mix: 0.25 }], ['plate', 'plate', { dry: 1, wet: 0.25, size: 0.6 }], OUT, SCOPE],
      `keys.pv>vco.voct keys.pg>env.gate vco.saw>vcf.in vco.sqr>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff
       vca.out>dly.in dly.out>plate.l plate.l>out.l plate.r>out.r keys.pv>scope.ch1 vca.out>scope.ch2`),
  },
  {
    name: 'Choir and kalimba', category: 'Keys & plucks',
    desc: 'Two samples on one keyboard: a choir up to B4, and a kalimba from C5 up. MULTI plays each for its own notes; the choir loops for as long as a key is held. It plays chords, and harder notes are louder.\n\n' +
      '**Play:** hold a chord low, and play a tune above it.\n\n' +
      '**Try:**\n- Click a sample in MULTI’s list, and move the keys it plays for with **Lowest** and **Highest**.\n- Under *Volume*, drag the points of the envelope.\n- Press **Load files** to add sounds of your own.',
    patch: build(
      [KEYS8, ['multi', 'multi', { rel: 20 }, {
        zones: [
          { sample: 'builtin:vox', low: 0, high: 71, root: 60, cents: 0, gain: 0.7, pan: -0.2, loop: { from: 0, to: 96000, kind: 'forward' } },
          { sample: 'builtin:kalimba', low: 72, high: 127, root: 60, cents: 0, gain: 1.2, pan: 0.2 },
        ],
        vol: { points: [[0, 0], [0.012, 1], [0.6, 0]], hold: 1 },
      }], ['room', 'plate', { wet: 0.25 }], OUT, SCOPE],
      `keys.pv>multi.voct keys.pg>multi.gate keys.pvel>multi.vel multi.l>room.l multi.r>room.r room.l>out.l room.r>out.r multi.l>scope.ch1 multi.r>scope.ch2`),
  },
  {
    name: 'Glass bells', category: 'Keys & plucks',
    desc: 'Clear, ringing bells: WAVE plays the Glass wavetable, and the envelope that lets each note die away also takes its high overtones down. It plays chords.\n\n' +
      '**Try:**\n- Turn **Position** for another kind of glass.\n- Choose **Tines** as the wavetable for an electric piano.',
    patch: build(
      [KEYS8, ['wave', 'wave', { pos: 0.1, pcv: 0.6 }, { built: 'glass' }], ['env', 'adsr', { a: 0.002, d: 2.2, s: 0, r: 1.6 }], ['vca', 'vca'], touch(0.6),
        ['plate', 'plate', { dry: 0.75, wet: 0.35, size: 0.6, decay: 0.65 }], OUT, SCOPE],
      `keys.pv>wave.voct keys.pg>env.gate env.env>wave.pos wave.out>vca.in env.env>vca.cv vca.out>vel.in keys.pvel>vel.cv vel.out>plate.l plate.l>out.l plate.r>out.r
       vel.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Bright plucks', category: 'Keys & plucks',
    desc: 'Short, bright plucks without a filter: WAVE’s *Opening saw* wavetable sounds like one, and an envelope runs back through it as each note dies away. Two copies of each note lie to the left and right, and DDL-2 repeats them.\n\n' +
      '**Play:** quick notes, or chords.\n\n' +
      '**Try:**\n- Turn **Position** up for brighter notes, or draw a line for it along a song.\n- Turn **Decay** for longer ones.\n- Choose **Tines** or **Pulse width** as the wavetable.',
    patch: build(
      [KEYS, ['wave', 'wave', { pos: 0.12, pcv: 0.55, uni: 2, det: 0.14 }, { built: 'opening' }], ['env', 'adsr', { a: 0.002, d: 0.38, s: 0, r: 0.25 }], ['vcal', 'vca', { level: 1 }], ['vcar', 'vca', { level: 1 }],
        ['vell', 'vca', { level: 1.6 }], ['velr', 'vca', { level: 1.6 }], ['echo', 'ddl', { time: 0.417, fb: 0.35, mix: 0.25 }], OUT, SCOPE],
      `keys.pv>wave.voct keys.pg>env.gate env.env>wave.pos wave.out>vcal.in wave.out2>vcar.in env.env>vcal.cv env.env>vcar.cv vcal.out>vell.in vcar.out>velr.in keys.pvel>vell.cv keys.pvel>velr.cv
       vell.out>echo.inl velr.out>echo.inr echo.outl>out.l echo.outr>out.r vell.out>scope.ch1 env.env>scope.ch2`),
  },
  {
    name: 'Strummed strings', category: 'Keys & plucks',
    desc: 'Chords that are strummed like a guitar: the notes you press together start one after another.\n\n' +
      'SPLIT takes the gates of the chord apart, a GATE delays each of the later ones a little more, and MERGE joins them again for ADSR. The pitches go to VCO as they are.\n\n' +
      '**Play:** chords of three or four notes.\n\n' +
      '**Try:**\n- raise **Delay** on the three GATEs for a slower strum, or give them very different ones for a broken chord\n- set the last GATE to **Set** with a short **Length**, and its note becomes a stab',
    patch: build(
      [['about', 'note', { width: 13 }, '# Strum\nPress **three or four keys** together.\n\nEach GATE starts its note a little later. Turn **Delay** on them to change the strum.'], KEYS, ['apart', 'split'],
        ['late2', 'gate', { mode: 0, delay: 0.035 }], ['late3', 'gate', { mode: 0, delay: 0.07 }], ['late4', 'gate', { mode: 0, delay: 0.105 }], ['join', 'merge'],
        ['vco', 'vco', { pw: 0.3 }], ['vcf', 'vcf', { cutoff: 900, res: 0.15, cv: 0.35 }], ['env', 'adsr', { a: 0.002, d: 0.9, s: 0.12, r: 0.6 }], ['vca', 'vca', { level: 0.6 }],
        ['wide', 'chorus', { rate: 0.3, depth: 0.35, mix: 0.35 }], ['hall', 'plate', { size: 0.5, decay: 0.45, dry: 1, wet: 0.22 }], OUT],
      `keys.pv>vco.voct keys.pg>apart.gate apart.g1>join.g1 apart.g2>late2.gate apart.g3>late3.gate apart.g4>late4.gate
       late2.out>join.g2 late3.out>join.g3 late4.out>join.g4 join.gate>env.gate
       vco.saw>vcf.in env.env>vcf.cutoff vcf.lpf>vca.in env.env>vca.cv vca.out>wide.l wide.outl>hall.l wide.outr>hall.r hall.l>out.l hall.r>out.r`),
  },
  {
    name: 'Drifting keys', category: 'Keys & plucks',
    desc: 'A soft keyboard whose tone never stands still, with low notes on the left and high ones on the right, as at a piano.\n\n' +
      'The upper half of XFADE drifts between a round triangle and a bright pulse, moved by a slow LFO. Its lower half gives every note its place: the pitch itself goes into **Pan CV**.\n\n' +
      '**Play:** chords with both hands, on headphones.\n\n' +
      '**Try:**\n- turn the LFO **Rate** up for a tone that wobbles\n- pull the LFO out of **Fade CV** and choose the tone with **Fade** yourself',
    patch: build(
      [['about', 'note', { width: 13 }, '# Drifting keys\nXFADE is used **twice** here:\n- its upper half blends two waves\n- its lower half places each note from left to right'], KEYS,
        ['vco', 'vco', { pw: 0.25 }], ['drift', 'lfo', { rate: 0.13, amp: 0.9 }], ['blend', 'xfade'], ['vcf', 'vcf', { cutoff: 1500, res: 0.1, cv: 0.3 }],
        ['env', 'adsr', { a: 0.004, d: 1.2, s: 0.35, r: 0.5 }], ['vca', 'vca', { level: 0.55 }], ['hall', 'plate', { size: 0.6, decay: 0.5, dry: 1, wet: 0.25 }], OUT],
      `keys.pv>vco.voct keys.pg>env.gate vco.tri>blend.a vco.sqr>blend.b drift.sin>blend.fcv blend.out>vcf.in env.env>vcf.cutoff vcf.lpf>vca.in env.env>vca.cv
       vca.out>blend.in keys.pv>blend.pcv blend.l>hall.l blend.r>hall.r hall.l>out.l hall.r>out.r`),
  },
];
