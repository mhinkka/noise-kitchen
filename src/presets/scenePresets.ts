// Presets that show off SCENES: one simple voice with three sounds to switch and morph between, and a
// melodic groove whose scenes hold different tunes, rhythms and mixes.
import type { Patch } from '../core/types';
import type { Preset } from './index';
import { A_MINOR, build, semi, voice, withScenes, type M } from '../presetKit';

const OUT: M = ['out', 'audio'];
const SCOPE: M = ['scope', 'scope'];

/** SEQ-3x8 knobs for row r (a, b or c) from notes in semitones above C. */
const row = (r: 'a' | 'b' | 'c', notes: number[]) => Object.fromEntries(notes.map((n, i) => [r + i, semi(n)]));
/** SEQ-3x8 trigger buttons from a rhythm of 1s and 0s. */
const rhythm = (on: number[]) => Object.fromEntries(on.map((v, i) => ['t' + i, v]));

/**
 * Scene morph: SEQ plays a short riff through a filtered saw voice. Scene 1 is a soft pluck, scene 2 a
 * bright, resonant stab, scene 3 a slow, wobbly swell.
 */
function sceneMorph(): Patch {
  const p = build(
    [['seq', 'seq', { bpm: 112, len: 0.45, p0: 0, p1: 12, p2: 7, p3: 3, p4: 0, p5: 10, p6: 7, p7: 3 }],
      ['vco', 'vco', { freq: -12 }], ['vcf', 'vcf', { cutoff: 500, res: 0.2, cv: 0.4 }], ['env', 'adsr', { a: 0.005, d: 0.25, s: 0.2, r: 0.2 }],
      ['vca', 'vca'], ['sc', 'scenes'], OUT, SCOPE],
    `seq.voct>vco.voct seq.gate>env.gate vco.saw>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff
     vca.out>out.l vca.out>out.r vca.out>scope.ch1 env.env>scope.ch2`);
  return withScenes(p, 'sc', [
    {},
    { vcf: { cutoff: 2400, res: 0.75, cv: 0.6 }, env: { a: 0.002, d: 0.12, s: 0, r: 0.1 } },
    { vcf: { cutoff: 180, res: 0.85, cv: 0.8 }, env: { a: 0.35, d: 0.8, s: 0.6, r: 0.6 }, seq: { len: 0.85 } },
  ]);
}

/**
 * Scene melody: a groove in A minor whose four scenes are four sections of a song, each with its own
 * tune, bass line, rhythm, drum pattern and mix. SEQ-3x8 row 1 is the tune and row 2 the bass, both run
 * through QUANT, so while Morph glides the notes from one tune to the next every passing note is in key.
 */
function sceneMelody(): Patch {
  const lead = voice('l', 'saw', {}, { cutoff: 900, res: 0.3, cv: 0.35 }, { a: 0.003, d: 0.35, s: 0.25, r: 0.25 }, 0.6);
  const bass = voice('b', 'saw', { freq: -24 }, { cutoff: 300, res: 0.3, cv: 0.45, drive: 0.3 }, { a: 0.003, d: 0.2, s: 0.4, r: 0.1 }, 0.7);
  const p = build(
    [['clock', 'clock', { bpm: 100 }], ['sc', 'scenes'],
      ['mel', 'seq3', { run: 1 }], ['lq', 'quant', A_MINOR], ...lead.mods, ['bq', 'quant', A_MINOR], ...bass.mods,
      ['eu', 'euclid', { len1: 16, hits1: 4, len3: 16, hits3: 4, rot3: 2 }], ['kick', 'kick', { decay: 0.45 }], ['hat', 'hat', { decay: 0.05 }],
      ['echo', 'ddl', { mode: 1, fb: 0.35, mix: 1 }], ['plate', 'plate', { dry: 0.9, wet: 0.35, size: 0.6 }],
      ['bus', 'mix', { l1: 0.8, l2: 0.35, l3: 0.75, l4: 0.6, master: 0.8 }], ['lmix', 'mix', { l1: 0.7, l2: 0.45, l3: 0, l4: 0, master: 1 }],
      OUT, SCOPE],
    `clock.x2>mel.clk clock.reset>mel.reset
     mel.cv1>lq.in lq.out>lvco.voct mel.trig>lenv.gate ${lead.wires}
     mel.cv2>bq.in bq.out>bvco.voct clock.x1>benv.gate ${bass.wires}
     clock.x4>eu.clk eu.out1>kick.trig eu.out3>hat.trig
     lvca.out>echo.inl clock.x1>echo.sync lvca.out>lmix.i1 echo.outl>lmix.i2
     kick.out>bus.i1 hat.out>bus.i2 bvca.out>bus.i3 lmix.out>bus.i4
     bus.out>plate.l plate.l>out.l plate.r>out.r bus.out>scope.ch1 lq.out>scope.ch2`);
  return withScenes(p, 'sc', [
    // 1 Calm: a low, sparse tune over the roots, kick on the beat, few hats
    { mel: { ...row('a', [9, 12, 16, 14, 12, 9, 7, 4]), ...row('b', [9, 9, 9, 9, 5, 5, 7, 7]), ...rhythm([1, 0, 1, 0, 1, 1, 0, 1]) } },
    // 2 Lift: higher, every eighth note plays, brighter, eighth-note hats
    { mel: { ...row('a', [16, 19, 21, 24, 21, 19, 16, 14]), ...row('b', [9, 9, 5, 5, 0, 0, 7, 7]), ...rhythm([1, 1, 1, 1, 1, 1, 1, 1]) },
      lvcf: { cutoff: 2200, res: 0.35 }, lenv: { d: 0.25 }, eu: { hits3: 8, rot3: 0 }, echo: { fb: 0.45 } },
    // 3 Peak: the top of the range, resonant, busy hats and a longer echo
    { mel: { ...row('a', [21, 24, 23, 21, 19, 16, 19, 23]), ...row('b', [5, 5, 7, 7, 9, 9, 9, 9]), ...rhythm([1, 1, 0, 1, 1, 1, 0, 1]) },
      lvcf: { cutoff: 4800, res: 0.5 }, lenv: { d: 0.2 }, eu: { hits1: 5, hits3: 12, rot3: 0 }, echo: { fb: 0.55 }, plate: { wet: 0.45 } },
    // 4 Night: slow falling notes, dark and long, half-time drums, deep echo and reverb
    { mel: { ...row('a', [9, 7, 4, 2, 4, 7, 9, 4]), ...row('b', [9, 9, 9, 9, 4, 4, 4, 4]), ...rhythm([1, 0, 0, 1, 0, 0, 1, 0]) },
      lvcf: { cutoff: 520, res: 0.6 }, lenv: { a: 0.02, d: 0.8, s: 0.4, r: 0.7 }, eu: { hits1: 2, hits3: 2, rot3: 4 },
      echo: { fb: 0.7 }, plate: { wet: 0.6 }, bus: { l2: 0.25 } },
  ]);
}

/** The SCENES presets, in the order the Instrument menu lists them. */
export const SCENE_PRESETS: Preset[] = [
  {
    name: 'Scene morph', category: 'Getting started',
    desc: 'Three sounds for one riff, kept in SCENES.\n\n' +
      '**Play:** press **Run** on SEQ-8, then click scene **1**, **2** or **3** to switch between a soft pluck, a bright resonant stab and a slow wobbly swell.\n\n' +
      '**Try:**\n- Turn **Morph**: it glides every knob from scene A to scene B, so you hear the filter and envelope travel from one sound to the other.\n- Pick other scenes with **A** and **B**.\n- Change some knobs and click an empty scene to store your own sound.',
    patch: sceneMorph(),
  },
  {
    name: 'Scene melody', category: 'Sequences & arpeggios',
    desc: 'A groove in A minor whose four scenes are four sections of a song: 1 Calm, 2 Lift, 3 Peak and 4 Night.\n\n' +
      'Each scene holds its own tune and bass line (the knobs of SEQ-3x8), rhythm, drum pattern, filter, echo and reverb.\n\n' +
      '**Play:** press **Run** on CLOCK.\n\n' +
      '**Try:**\n- Click a scene to jump to it.\n- Set **A** and **B** and turn **Morph** slowly: the notes glide from one tune to the next through QUANT, so every passing note stays in key, while the sound and the drums change along.\n- MIDI-learn **Morph** to play the song from a controller.',
    patch: sceneMelody(),
  },
];
