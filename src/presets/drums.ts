// Built-in instruments, Drums & percussion: drums and percussion.
import { build } from '../presetKit';
import { cells, KEYS, OUT, SCOPE, MIX0, touch } from './parts';
import type { Preset } from './index';

/** A row of drums for the tour's sequencers: a step for each MIDI note, or 0 for a rest, on the 0–10 V range above note 36. A rest is a note above the last drum. */
const drumRow = (row: string, notes: readonly number[]) => Object.fromEntries(notes.map((n, i) => [row + i, ((n || 84) - 36) / 120]));

/** The built-in instruments in the category Drums & percussion. */
export const DRUMS: Preset[] = [
  {
    name: 'GM drum kit', category: 'Drums & percussion', gm: 'drums',
    desc: 'A whole drum kit: KIT plays a drum of its own for each note, in General MIDI\'s order. This is what plays the drums of a MIDI file.\n\n' +
      'The low keys are the kit itself: bass drums, snares, hi-hats, toms and cymbals. Further up are bongos, congas, timbales and other hand percussion.\n\n' +
      '**Play:** press the pads, or the keys **A** to **\\\'**. **Z** and **X** move on to other drums.\n\n' +
      '**Try:**\n- Put it on a track, and record yourself or write a beat in the piano roll.\n- Turn **Tune** and **Decay** for a tighter or a bigger kit.',
    patch: build([['kit', 'kit'], OUT, SCOPE], 'kit.l>out.l kit.r>out.r kit.l>scope.ch1 kit.r>scope.ch2'),
  },
  {
    name: 'Drums in a big room', category: 'Drums & percussion',
    desc: 'The drum kit recorded from the far end of a live room, as on many rock records: ROOM gives the walls, and COMP squeezes them so that the room breathes between the hits.\n\n' +
      '**Play:** press the pads, or the keys **A** to **\\\'**. **Z** and **X** move on to other drums.\n\n' +
      '**Try:**\n- Turn ROOM **Wet** for more or less of it, and **Decay** up for the 1980s.\n- Turn **Size** down to 4 m for a kit in a cupboard.',
    patch: build(
      [['kit', 'kit'], ['room', 'room', { size: 10, decay: 0.8, dist: 0.85, damp: 0.3, lowcut: 90, dry: 1, wet: 0.6 }],
        ['comp', 'comp', { thresh: -18, ratio: 4, att: 0.02, rel: 0.12, makeup: 3 }], OUT, SCOPE],
      'kit.l>room.l kit.r>room.r room.l>comp.l room.r>comp.r comp.outl>out.l comp.outr>out.r kit.l>scope.ch1 comp.outl>scope.ch2'),
  },
  {
    name: 'Drum kit tour', category: 'Drums & percussion',
    desc: 'Shows what KIT can do: a steady beat, and over it four sections of two bars, each with other drums.\n\n' +
      '- **1 KICK AND SNARE**: ghost notes and hand claps\n- **2 HI-HATS**: each closed hat cuts off the open one before it\n- **3 TOMS AND CYMBALS**: a fill around the kit\n- **4 HAND PERCUSSION**: congas, bongos, cowbell, claves and maracas\n\n' +
      'TRIGS plays the beat into the trigger jacks. The sections come through **Gate** and **V/Oct**, where each voltage is a drum: SEQ-SW picks one of four sequencer rows every two bars. Another row goes to **Vel** for the accents.\n\n' +
      'Kick, snare and hi-hats have jacks of their own, so COMP, PLATE and CHORUS each treat one of them. The other drums stay in the stereo mix.\n\n' +
      '**Play:** press **Run** on CLOCK.\n\n' +
      '**Try:**\n- Click cells on TRIGS to change the beat.\n- Turn **Tune**, **Decay** and **Tone** on KIT.\n- Click a step of SEQ-SW to jump to its section.',
    patch: build(
      [['clock', 'clock', { bpm: 104 }],
        ['beat', 'trigs', cells([[0, 8, 10], [4, 12], [0, 4, 8, 12], []])],
        ['rows', 'seq3', { track: 0, run: 1, range: 0, ...drumRow('a', [0, 0, 36, 38, 39, 0, 36, 38]), ...drumRow('b', [0, 42, 46, 44, 0, 42, 46, 44]), ...drumRow('c', [0, 50, 48, 47, 49, 45, 43, 41]) }],
        ['more', 'seq3', { track: 0, run: 1, range: 0, ...drumRow('a', [0, 63, 64, 60, 61, 56, 75, 70]), ...Object.fromEntries([9, 5, 7, 5.5, 8.5, 5, 7, 6].map((v, i) => ['b' + i, v / 10])) }],
        ['pick', 'seqsw'], ['kit', 'kit', { drum: 36 }],
        ['comp', 'comp', { thresh: -20, ratio: 4, att: 0.01, rel: 0.12, makeup: 3 }], ['plate', 'plate', { dry: 1, wet: 0.3, size: 0.45, decay: 0.45 }],
        ['chorus', 'chorus', { rate: 0.25, depth: 0.6 }], OUT, SCOPE],
      `clock.x4>beat.clk clock.x4>rows.clk clock.x4>more.clk clock.d8>pick.clk
       clock.reset>beat.rst clock.reset>rows.reset clock.reset>more.reset clock.reset>pick.reset
       beat.o1>kit.kick beat.o2>kit.snare beat.o3>kit.closed beat.o4>kit.open
       rows.cv1>pick.i1 rows.cv2>pick.i2 rows.cv3>pick.i3 more.cv1>pick.i4 pick.out>kit.voct rows.trig>kit.gate more.cv2>kit.vel
       kit.l>out.l kit.r>out.r kit.kicko>comp.l comp.outl>out.l comp.outl>out.r kit.snareo>plate.l plate.l>out.l plate.r>out.r
       kit.hatso>chorus.l chorus.outl>out.l chorus.outr>out.r pick.out>scope.ch1 kit.perco>scope.ch2`),
  },
  {
    name: 'Drum grid beat', category: 'Drums & percussion',
    desc: 'The easiest way to make a beat. TRIGS is a drum machine grid: each row plays one drum, each column is a sixteenth note.\n\n' +
      'Row 1 is KICK, row 2 SNARE, row 3 the closed HAT and row 4 an open HAT.\n\n' +
      '**Play:** press **Run** on TRIGS, then click cells to light or clear them, or drag along a row to paint.\n\n' +
      '**Try:** turn **Swing** up for a shuffle.',
    patch: build(
      [['grid', 'trigs', { bpm: 100, swing: 0.25, c1_14: 1, c3_6: 1, c3_14: 1, c2_6: 0, c2_14: 0, c0_10: 1 }],
        ['kick', 'kick'], ['snare', 'snare'], ['hat', 'hat'], ['open', 'hat', { decay: 0.4, tune: 0.9 }],
        ['mix', 'mix', { l1: 0.9, l2: 0.7, l3: 0.45, l4: 0.35, master: 0.8 }], OUT, SCOPE],
      `grid.o1>kick.trig grid.o2>snare.trig grid.o3>hat.trig grid.o4>open.trig
       kick.out>mix.i1 snare.out>mix.i2 hat.out>mix.i3 open.out>mix.i4 mix.out>out.l grid.o1>scope.ch1 mix.out>scope.ch2`),
  },
  {
    name: 'Macro drums', category: 'Drums & percussion',
    desc: 'One MACRO plays kick, snare and hi-hat.\n\n' +
      'SEQ-8\'s pitch row drives the Model input, so each step picks a drum (0 = kick, 7 = snare, 15 and up = hat) and its gate strikes it.\n\n' +
      '**Play:** press **Run**.\n\n' +
      '**Try:** edit the steps to make your own beat.',
    patch: build(
      [['seq', 'seq', { track: 0, bpm: 112, len: 0.2, p0: 0, p1: 24, p2: 7, p3: 24, p4: 0, p5: 0, p6: 7, p7: 24, g0: 1, g1: 1, g2: 1, g3: 1, g4: 1, g5: 1, g6: 1, g7: 1 }],
        ['osc', 'macro', { model: 13, harm: 0.45, timbre: 0.35, morph: 0.35 }], OUT, SCOPE],
      `seq.voct>osc.model seq.gate>osc.trig osc.out>out.l osc.out>scope.ch1 seq.gate>scope.ch2`),
  },
  {
    name: 'Step drum machine', category: 'Drums & percussion',
    desc: 'SEQ-3x8 as a drum machine: step gates 1 and 5 trigger KICK, steps 3 and 7 SNARE, and Trig plays HAT on every step whose trigger button is on.\n\n' +
      '**Play:** press **Run**.\n\n' +
      '**Try:** switch the trigger buttons to change the hats.',
    patch: build(
      [['seq', 'seq3', { bpm: 112, t0: 0, t1: 1, t2: 0, t3: 1, t4: 0, t5: 1, t6: 1, t7: 1 }],
        ['kick', 'kick'], ['snare', 'snare'],
        ['hat', 'hat', { decay: 0.05 }], ['mix', 'mix', { ...MIX0, l1: 0.9, l2: 0.7, l3: 0.45 }], OUT, SCOPE],
      `seq.s0>kick.trig seq.s4>kick.trig seq.s2>snare.trig seq.s6>snare.trig seq.trig>hat.trig
       kick.out>mix.i1 snare.out>mix.i2 hat.out>mix.i3 mix.out>out.l mix.out>scope.ch1 seq.trig>scope.ch2`),
  },
  {
    name: 'Coin-toss drums', category: 'Drums & percussion',
    desc: 'An LFO clock goes into COIN, which tosses two coins on every beat, so the groove never quite repeats.\n\n' +
      'Channel 1 sends most beats to a closed hi-hat and some to a snare; channel 2 (fed by the same clock) fires the kick on about a third of the beats.\n\n' +
      '**Try:** turn the **Prob** knobs to make it busier or sparser.',
    patch: build(
      [['clock', 'lfo', { rate: 6, amp: 1 }], ['coin', 'coin', { prob1: 0.22, prob2: 0.65 }],
        ['hat', 'hat', { decay: 0.05 }], ['snare', 'snare'],
        ['kick', 'kick'], ['mix', 'mix', { ...MIX0, l1: 0.45, l2: 0.7, l3: 0.9 }],
        ['plate', 'plate', { dry: 0.85, wet: 0.2, size: 0.3, decay: 0.35 }], OUT, SCOPE],
      `clock.sqr>coin.in1 coin.a1>hat.trig coin.b1>snare.trig coin.a2>kick.trig hat.out>mix.i1 snare.out>mix.i2 kick.out>mix.i3
       mix.out>plate.l plate.l>out.l plate.r>out.r coin.a2>scope.ch1 coin.b1>scope.ch2`),
  },
  {
    name: 'Polyrhythm 4:3', category: 'Drums & percussion',
    desc: 'Four against three from one CLOCK: ×4 plays a hi-hat in sixteenths while ×3 rings a MACRO Modal bell in triplets over KICK on every beat (×1). The patterns line up again on every beat.\n\n' +
      '**Play:** press **Run** on CLOCK, and look at ×4 and ×3 on SCOPE.',
    patch: build(
      [['clock', 'clock', { bpm: 96 }],
        ['hat', 'hat', { decay: 0.05 }],
        ['bell', 'macro', { model: 12, freq: 7, harm: 0.35, timbre: 0.6, morph: 0.4 }],
        ['kick', 'kick'],
        ['mix', 'mix', { l1: 0.4, l2: 0.6, l3: 0.9, l4: 0, master: 0.8 }],
        ['plate', 'plate', { dry: 0.85, wet: 0.3, size: 0.45, decay: 0.5 }], OUT, SCOPE],
      `clock.x4>hat.trig clock.x3>bell.trig clock.x1>kick.trig hat.out>mix.i1 bell.out>mix.i2 kick.out>mix.i3
       mix.out>plate.l plate.l>out.l plate.r>out.r clock.x4>scope.ch1 clock.x3>scope.ch2`),
  },
  {
    name: 'Divided drums', category: 'Drums & percussion',
    desc: 'One clock, four speeds: DIV turns CLOCK ×1 into ×4 for the hi-hat, ×1 for the kick, ÷3 for the snare and ÷7 for a MACRO bell.\n\n' +
      'The snare and bell come round on different beats each bar and only meet again after 21 beats, so the groove keeps shifting. CLOCK Reset into DIV Reset lines them up when the clock starts.\n\n' +
      '**Play:** press **Run** on CLOCK.\n\n' +
      '**Try:** turn DIV’s **Ratio** knobs: ÷2 and ÷4 make it steady again, ÷5 and ÷7 make it wander.',
    patch: build(
      [['clock', 'clock', { bpm: 104 }],
        ['div', 'div', { r1: 11, r2: 8, r3: 6, r4: 2 }],
        ['hat', 'hat', { decay: 0.05 }], ['kick', 'kick'], ['snare', 'snare'],
        ['bell', 'macro', { model: 12, freq: 12, harm: 0.4, timbre: 0.55, morph: 0.35 }],
        ['mix', 'mix', { l1: 0.4, l2: 0.9, l3: 0.6, l4: 0.5, master: 0.8 }],
        ['plate', 'plate', { dry: 0.85, wet: 0.25, size: 0.4, decay: 0.45 }], OUT, SCOPE],
      `clock.x1>div.clk clock.reset>div.reset div.o1>hat.trig div.o2>kick.trig div.o3>snare.trig div.o4>bell.trig
       hat.out>mix.i1 kick.out>mix.i2 snare.out>mix.i3 bell.out>mix.i4
       mix.out>plate.l plate.l>out.l plate.r>out.r div.o3>scope.ch1 div.o4>scope.ch2`),
  },
  {
    name: 'Drum loop', category: 'Drums & percussion',
    desc: 'A one-bar beat that loops while you hold any key.\n\n' +
      '**Try:**\n- Turn **Pitch** to change its speed.\n- Turn **Start** and **End** to loop part of it.\n- Turn the VCF to filter it.',
    patch: build(
      [KEYS, ['smp', 'sampler', { loop: 1, rel: 0.03, level: 0.9 }, 'builtin:drums'], ['vcf', 'vcf', { cutoff: 18000, res: 0.15 }], OUT, SCOPE],
      `keys.gate>smp.gate smp.out>vcf.in vcf.lpf>out.l smp.out>scope.ch1`),
  },
  {
    name: 'Kick drum', category: 'Drums & percussion',
    desc: 'KICK on its own, from a deep kick on the low keys to toms further up.\n\n' +
      'KEYS V/Oct also goes to Tune, so higher keys play higher drums.\n\n' +
      '**Play:** press any key to hit it.\n\n' +
      '**Try:**\n- Turn **Decay** for a short or booming kick.\n- Turn **Snap** for a soft or punchy attack.',
    patch: build(
      [KEYS, ['kick', 'kick'], touch(), OUT, SCOPE],
      `keys.gate>kick.trig keys.voct>kick.tune kick.out>vel.in keys.vel>vel.cv vel.out>out.l vel.out>scope.ch1 keys.gate>scope.ch2`),
  },
  {
    name: 'Snare drum', category: 'Drums & percussion',
    desc: 'SNARE on its own: higher keys tune it up. Snap sets how much of the rattling snare wires you hear, and Decay sets how long the wires ring.\n\n' +
      '**Play:** press any key to hit it.\n\n' +
      '**Try:** turn **Snap** down for a tom-like knock, up for a bright crack or a clap.',
    patch: build(
      [KEYS, ['snare', 'snare'], ['plate', 'plate', { dry: 0.9, wet: 0.25, size: 0.4, decay: 0.4 }], OUT, SCOPE],
      `keys.gate>snare.trig keys.voct>snare.tune snare.out>plate.l plate.l>out.l plate.r>out.r snare.out>scope.ch1 keys.gate>scope.ch2`),
  },
  {
    name: 'Hi-hat', category: 'Drums & percussion',
    desc: 'Closed and open hi-hats: EUCLID plays a closed HAT on 12 of 16 sixteenths and an open HAT on the four off-beats.\n\n' +
      '**Play:** press **Run** on EUCLID.\n\n' +
      '**Try:**\n- Turn **Decay** to open or close each hat.\n- Turn **Snap** from noise to metallic ring.\n- Turn EUCLID\'s **Hits** knobs for new patterns.',
    patch: build(
      [['euclid', 'euclid', { bpm: 110, len1: 16, hits1: 12, rot1: 0, hits2: 0, len3: 16, hits3: 4, rot3: 2 }],
        ['hat1', 'hat', { decay: 0.045, snap: 0.45 }], ['hat2', 'hat', { decay: 0.35, snap: 0.6 }],
        ['mix', 'mix', { ...MIX0, l1: 0.5, l2: 0.6, master: 0.8 }], OUT, SCOPE],
      `euclid.out1>hat1.trig euclid.out3>hat2.trig hat1.out>mix.i1 hat2.out>mix.i2 mix.out>out.l mix.out>scope.ch1 hat2.out>scope.ch2`),
  },
  {
    name: 'Logic rhythms', category: 'Drums & percussion',
    desc: 'Drum patterns made with gate logic from one CLOCK.\n\n' +
      '- **KICK**: plays every beat.\n- **CLAP**: ×1 Xor ÷2, which lands on "and-1, 2, and-3, 4".\n- **HI-HATS**: ×4 And a gate from the comparator, which is high while a slow LFO is above Threshold, so the hats come and go over the bars.\n\n' +
      '**Play:** press **Run** on CLOCK.',
    patch: build(
      [['clock', 'clock', { bpm: 112 }], ['logic1', 'logic'], ['logic2', 'logic', { th: 1.5 }], ['lfo', 'lfo', { rate: 0.11, amp: 1 }],
        ['kick', 'kick'], ['clap', 'snare', { tune: 230, decay: 0.16, snap: 0.95 }],
        ['hat', 'hat', { decay: 0.05 }], ['mix', 'mix', { ...MIX0, l1: 0.9, l2: 0.55, l3: 0.4, master: 0.6 }], OUT, SCOPE],
      `clock.x1>kick.trig clock.x1>logic1.a clock.d2>logic1.b logic1.xor>clap.trig
       clock.x4>logic2.a lfo.sin>logic2.in logic2.gt>logic2.b logic2.and>hat.trig
       kick.out>mix.i1 clap.out>mix.i2 hat.out>mix.i3 mix.out>out.l mix.out>scope.ch1 lfo.sin>scope.ch2`),
  },
  {
    name: 'Euclidean drums', category: 'Drums & percussion',
    desc: 'A drum machine without step buttons: EUCLID spreads 4 kicks, 2 snares (rotated onto beats 2 and 4) and 11 hi-hats evenly over 16 steps.\n\n' +
      '**Play:** press **Run**.\n\n' +
      '**Try:** turn the **Hits** and **Rotate** knobs to find new grooves; the rings show each pattern.',
    patch: build(
      [['euclid', 'euclid', { bpm: 116, len1: 16, hits1: 4, rot1: 0, len2: 16, hits2: 2, rot2: 4, len3: 16, hits3: 11, rot3: 0 }],
        ['kick', 'kick'], ['snare', 'snare'],
        ['hat', 'hat', { decay: 0.05 }], ['mix', 'mix', { ...MIX0, l1: 0.9, l2: 0.65, l3: 0.35, master: 0.6 }], OUT, SCOPE],
      `euclid.out1>kick.trig euclid.out2>snare.trig euclid.out3>hat.trig
       kick.out>mix.i1 snare.out>mix.i2 hat.out>mix.i3 mix.out>out.l mix.out>scope.ch1`),
  },
  {
    name: 'Glued drum bus', category: 'Drums & percussion',
    desc: 'COMP across a whole drum mix: a moderate ratio and a 20 ms attack let each hit\'s click through, then hold the body of the kit together, with Makeup bringing the level back up.\n\n' +
      '**Play:** press **Run** on EUCLID.\n\n' +
      '**Try:** compare by turning **Ratio** down to 1:1, which switches the compression off.',
    patch: build(
      [['euclid', 'euclid', { bpm: 96, len1: 16, hits1: 5, rot1: 0, len2: 16, hits2: 2, rot2: 4, len3: 16, hits3: 9, rot3: 1 }],
        ['kick', 'kick'], ['snare', 'snare'],
        ['hat', 'hat', { decay: 0.05 }], ['mix', 'mix', { ...MIX0, l1: 0.9, l2: 0.7, l3: 0.45, master: 0.65 }],
        ['comp', 'comp', { thresh: -20, ratio: 4, att: 0.02, rel: 0.15, makeup: 2 }], OUT, SCOPE],
      `euclid.out1>kick.trig euclid.out2>snare.trig euclid.out3>hat.trig kick.out>mix.i1 snare.out>mix.i2 hat.out>mix.i3
       mix.out>comp.l comp.outl>out.l mix.out>scope.ch1 comp.outl>scope.ch2`),
  },
  {
    name: 'Gated tops', category: 'Drums & percussion',
    desc: 'Snare and hi-hats from the TRIGS grid, for a track: they are heard while the track plays a note, whatever its pitch.\n\n' +
      'TRACK IN’s gate opens a VCA after the drums. TRIGS keeps to the song by itself.\n\n' +
      '**Play:** draw a long note on the track where the drums should play, then press Play from its start.\n\n' +
      '**Try:** click cells on TRIGS to change the beat.',
    patch: build(
      [['trk', 'trackin'], ['grid', 'trigs', {
        run: 1, ...Object.fromEntries(Array.from({ length: 16 }, (_, s) => [[`c0_${s}`, 0], [`c2_${s}`, s % 4 === 2 ? 0 : 1], [`c3_${s}`, s % 4 === 2 ? 1 : 0]]).flat()),
      }],
        ['snare', 'snare'], ['hat', 'hat', { decay: 0.04 }], ['open', 'hat', { decay: 0.22, tune: 0.9 }], ['mix', 'mix', { ...MIX0, l1: 0.75, l2: 0.22, l3: 0.4, master: 0.8 }],
        ['env', 'adsr', { a: 0.001, d: 0.01, s: 1, r: 0.05 }], ['vca', 'vca'], ['plate', 'plate', { dry: 1, wet: 0.12, size: 0.35, decay: 0.35 }], OUT, SCOPE],
      `grid.o2>snare.trig grid.o3>hat.trig grid.o4>open.trig snare.out>mix.i1 hat.out>mix.i2 open.out>mix.i3
       mix.out>vca.in trk.gate>env.gate env.env>vca.cv vca.out>plate.l plate.l>out.l plate.r>out.r grid.o2>scope.ch1 vca.out>scope.ch2`),
  },
];
