// Example song: a house track in C minor, arranged with clips: an intro, a groove, a break and a drop. It mixes written
// notes with sequencers. A sequencer follows the song by itself, and here it is heard only while its track holds a
// note, so a clip switches it on and off.
import type { Song } from '../core/song';
import { build } from '../presetKit';
import { KEYS, MIX0, OUT, SCOPE } from '../presets/parts';
import { bars, example, hold, instrument, makeSong, melody } from './songKit';

const tops = () => instrument('Gated tops', 'Drums & percussion',
  'Snare and hi-hats from the TRIGS grid, for a track: they are heard while the track plays a note, whatever its pitch.\n\n' +
  'TRACK IN’s gate opens a VCA after the drums. TRIGS keeps to the song by itself.\n\n' +
  '**Play:** draw a long note on the track where the drums should play, then press Play.\n\n' +
  '**Try:** click cells on TRIGS to change the beat.',
  build(
    [['trk', 'trackin'], ['grid', 'trigs', {
      run: 1, ...Object.fromEntries(Array.from({ length: 16 }, (_, s) => [[`c0_${s}`, 0], [`c2_${s}`, s % 4 === 2 ? 0 : 1], [`c3_${s}`, s % 4 === 2 ? 1 : 0]]).flat()),
    }],
      ['snare', 'snare'], ['hat', 'hat', { decay: 0.04 }], ['open', 'hat', { decay: 0.22, tune: 0.9 }], ['mix', 'mix', { ...MIX0, l1: 0.75, l2: 0.22, l3: 0.4, master: 0.8 }],
      ['env', 'adsr', { a: 0.001, d: 0.01, s: 1, r: 0.05 }], ['vca', 'vca'], ['plate', 'plate', { dry: 1, wet: 0.12, size: 0.35, decay: 0.35 }], OUT, SCOPE],
    `grid.o2>snare.trig grid.o3>hat.trig grid.o4>open.trig snare.out>mix.i1 hat.out>mix.i2 open.out>mix.i3
     mix.out>vca.in trk.gate>env.gate env.env>vca.cv vca.out>plate.l plate.l>out.l plate.r>out.r grid.o2>scope.ch1 vca.out>scope.ch2`));

const acid = () => instrument('Gated acid', 'Bass',
  'An acid line from SEQ-8, for a track: it plays while the track holds a note, whatever its pitch.\n\n' +
  'LOGIC lets the sequencer’s gate through only while TRACK IN’s gate is open too. A slow LFO opens and closes the filter.\n\n' +
  '**Play:** draw a long note on the track where the line should play, then press Play.\n\n' +
  '**Try:**\n- turn **Cutoff** and **Res** on VCF\n- change the steps on SEQ-8',
  build(
    [['trk', 'trackin'], ['seq', 'seq', { run: 1, len: 0.45, p0: 0, p1: 0, p2: 12, p3: 0, p4: 3, p5: 0, p6: 10, p7: 7, g0: 1, g1: 1, g2: 1, g3: 0, g4: 1, g5: 1, g6: 1, g7: 1 }],
      ['and', 'logic'], ['lfo', 'lfo', { rate: 0.05, amp: 0.25 }], ['vco', 'vco', { freq: -12 }], ['vcf', 'vcf', { cutoff: 420, res: 0.7, cv: 0.45 }],
      ['env', 'adsr', { a: 0.002, d: 0.18, s: 0.1, r: 0.08 }], ['vca', 'vca', { level: 0.8 }], ['dly', 'delay', { time: 0.363, fb: 0.4, mix: 0.3 }], OUT, SCOPE],
    `trk.gate>and.a seq.gate>and.b and.and>env.gate seq.voct>vco.voct vco.saw>vcf.in lfo.tri>vcf.cutoff env.env>vcf.cutoff
     vcf.lpf>vca.in env.env>vca.cv vca.out>dly.in dly.out>out.l vca.out>scope.ch1 env.env>scope.ch2`));

const stabs = () => instrument('House stabs', 'Keys & plucks',
  'Short chords with an echo: four voices on poly cables, closed quickly by the filter.\n\n' +
  '**Try:** turn **D** on ADSR up for longer chords.',
  build(
    [KEYS, ['vco', 'vco', { pw: 0.4 }], ['vcf', 'vcf', { cutoff: 600, res: 0.25, cv: 0.45 }], ['env', 'adsr', { a: 0.002, d: 0.22, s: 0.1, r: 0.18 }],
      ['vca', 'vca', { level: 0.5 }], ['dly', 'delay', { time: 0.363, fb: 0.35, mix: 0.25 }], ['plate', 'plate', { dry: 1, wet: 0.25, size: 0.6 }], OUT, SCOPE],
    `keys.pv>vco.voct keys.pg>env.gate vco.saw>vcf.in vco.sqr>vcf.in vcf.lpf>vca.in env.env>vca.cv env.env>vcf.cutoff
     vca.out>dly.in dly.out>plate.l plate.l>out.l plate.r>out.r keys.pv>scope.ch1 vca.out>scope.ch2`));

/** The four chords that go round, a bar each, in C minor: Cm7, A♭maj7, Fm7 and Gm7. */
const CHORDS = ['C4+D#4+G4+A#4', 'C4+D#4+G4+G#4', 'C4+D#4+F4+G#4', 'A#3+D4+F4+G4'];
const BASS = ['C4', 'G#3', 'F4', 'G3'];

const KICK = melody('0.25/ C4 0.75/ - 0.25/ C4 0.75/ - 0.25/ C4 0.75/ - 0.25/ C4');
const BASSLINE = melody(BASS.map(n => `0.5/ - 0.25/ ${n} ${n} 0.5/ - ${n} 0.5/ - 0.25/ ${n} ${n} 0.5/ - ${n}`).join(' '));
const STABS = melody(CHORDS.map(c => `0.25/ ${c} 0.5/ - 0.25/ ${c} 0.5/ - 0.25/ ${c} 0.75/ - 0.25/ ${c} 1.25/ -`).join(' '));
const PADS = melody(CHORDS.map(c => `4/ ${c}`).join(' '));
const TUNE = melody('1.5/ G5 0.5/ A#5 2/ C6 1.5/ G5 0.5/ D#5 2/ G#5 1.5/ F5 0.5/ G5 2/ G#5 1.5/ G5 0.5/ F5 2/ D5');

/** The song, in bars: intro 0–8, groove 8–24, break 24–32, drop 32–48, and an outro to 56. */
export const house = (name: string): Song => makeSong(name, 124, [
  { name: 'Kick', instrument: example('Kick drum'), clips: [bars(0, 24, KICK, 1), bars(32, 56, KICK, 1)], vol: 0.85 },
  { name: 'Tops', instrument: tops(), clips: [hold(4, 24), hold(30, 52)], vol: 1.3 },
  { name: 'Bass', instrument: example('Fat bass'), clips: [bars(8, 24, BASSLINE, 4), bars(32, 52, BASSLINE, 4)], vol: 0.65 },
  { name: 'Stabs', instrument: stabs(), clips: [bars(8, 24, STABS, 4), bars(32, 48, STABS, 4)], vol: 0.6, pan: -0.2 },
  { name: 'Acid', instrument: acid(), clips: [hold(16, 24), hold(40, 54)], vol: 0.6, pan: 0.25 },
  { name: 'Pad', instrument: example('Poly PWM strings'), clips: [bars(24, 32, PADS, 4), bars(32, 48, PADS, 4)], vol: 0.3 },
  { name: 'Bell', instrument: example('Electric bell'), clips: [bars(24, 32, TUNE, 4), bars(40, 48, TUNE, 4)], vol: 0.3, pan: 0.2 },
]);
