// Example song: a slow ambient piece in A minor. A few long notes are written; the bells choose their own, so it is never
// the same twice. Their track holds a note for as long as they may play.
import type { Song } from '../core/song';
import { build } from '../presetKit';
import { MIX0, OUT, SCOPE } from '../presets/parts';
import { bars, example, hold, instrument, makeSong, melody } from './songKit';

const bells = () => instrument('Gated bells', 'Generative',
  'Bells that choose their own notes, for a track: they play while the track holds a note, whatever its pitch.\n\n' +
  'Two slow LFOs at unrelated rates are added in a MIX, and QUANT turns their sum into A minor pentatonic notes. On each beat of TRACK IN’s clock, COIN decides whether a bell is struck. TRACK IN’s gate opens a VCA after them, and lets them fade when the note ends.\n\n' +
  '**Play:** draw a long note on the track where the bells should play, then press Play.\n\n' +
  '**Try:** turn **Prob 1** on COIN for more or fewer bells.',
  build(
    [['trk', 'trackin', { rate: 1 }], ['lfo1', 'lfo', { rate: 0.07, amp: 0.35 }], ['lfo2', 'lfo', { rate: 0.19, amp: 0.2 }], ['add', 'mix', { ...MIX0, l1: 1, l2: 1, master: 1 }],
      ['quant', 'quant', { n1: 0, n3: 0, n5: 0, n6: 0, n8: 0, n10: 0, n11: 0 }], ['coin', 'coin', { prob1: 0.6 }],
      ['osc', 'macro', { model: 12, harm: 0.35, timbre: 0.5, morph: 0.6 }], ['env', 'adsr', { a: 0.002, d: 0.01, s: 1, r: 3 }], ['vca', 'vca'],
      ['plate', 'plate', { dry: 0.5, wet: 0.5, size: 0.8, decay: 0.72, predelay: 0.04, mspeed: 0.3, mdepth: 0.6 }], OUT, SCOPE],
    `lfo1.tri>add.i1 lfo2.sin>add.i2 add.out>quant.in quant.out>osc.voct trk.clk>coin.in1 coin.a1>osc.trig trk.gate>env.gate env.env>vca.cv
     osc.out>vca.in vca.out>plate.l plate.l>out.l plate.r>out.r quant.out>scope.ch1 vca.out>scope.ch2`));

/** The chords that go round, two bars each: Am9, Fmaj7, Cmaj7 and G6. */
const CHORDS = melody('8/ A4+C5+E5+B5 F4+A4+C5+E5 G4+C5+E5+B5 G4+B4+D5+E5');
const ROOTS = melody('8/ A2 F2 C3 G2');
const VOICE = melody('6/ E5 2/ D5 8/ C5 6/ B4 2/ C5 8/ D5');

/** The song, in bars: the pad and the bells come in first, then the low notes and the choir, and they leave one by one. */
export const ambient = (name: string): Song => makeSong(name, 60, [
  { name: 'Bells', instrument: bells(), clips: [hold(2, 38)], vol: 0.9 },
  { name: 'Pad', instrument: example('Poly PWM strings'), clips: [bars(0, 40, CHORDS, 8)], vol: 0.4 },
  { name: 'Low notes', instrument: example('String pad'), clips: [bars(8, 40, ROOTS, 8)], vol: 0.6 },
  { name: 'Choir', instrument: example('Choir pad'), clips: [bars(16, 32, VOICE, 8)], vol: 1.6, pan: 0.15 },
]);
