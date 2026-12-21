// Built-in instruments for General MIDI programs 25–56: guitars, basses, bowed strings and voices.
import type { Preset } from '../index';
import type { M } from '../../presetKit';
import { adsr, BENT, body, HALL, played, puff, ROOM, struck, vibrato, type Layer } from './voice';

/** A string of MACRO's, plucked by each key. timbre: how bright, ring: how long, stiff: how metallic. */
const string = (timbre: number, ring: number, stiff = 0, freq = 0, id = 'string'): Layer => ({
  mods: [[id, 'macro', { model: 11, harm: stiff, timbre, morph: ring, freq }]],
  wires: `keys.pv>${id}.voct keys.pg>${id}.trig`,
});
/** Two slightly detuned saws into `to`. */
const saws = (to: string, apart = 0.08, freq = 0): Layer => ({
  mods: [['vco1', 'vco', { freq, ...BENT }], ['vco2', 'vco', { freq, fine: apart, ...BENT }]],
  wires: `keys.pv>vco1.voct keys.pv>vco2.voct vco1.saw>${to}.in vco2.saw>${to}.in`,
});
/** How a plucked string ends when its key is let go: a finger damps it. */
const DAMPED = [0.001, 0.01, 1, 0.3] as const;
const CHORUS: M = ['chorus', 'chorus', { rate: 0.7, depth: 0.4, fb: 0, mix: 0.4 }];
/** An amplifier for all the notes of a chord together, as a guitar has: MIX adds them up, FOLD drives them, VCF is the loudspeaker. */
const amplifier = (drive: number, speaker: number, volume = 0.3): Layer => ({
  mods: [['sum', 'mix', { l1: 1, master: 1 }], ['fold', 'fold', { fold: 0, drive }], ['cab', 'vcf', { cutoff: speaker, res: 0.12 }], ['volume', 'vca', { level: volume }]],
  wires: 'vel.out>sum.i1 sum.out>fold.in fold.out>cab.in cab.lpf>volume.in',
});

/** The built-in instruments that stand for programs 25 to 56. Those missing here are among the other built-in instruments. */
export const GM_STRINGS: Preset[] = [
  {
    name: 'Nylon guitar', category: 'Keys & plucks', gm: 25,
    desc: 'The classical guitar with its soft strings, warm and round. MACRO’s String model plucks a string for every key, up to eight at once.\n\n**Play:** broken chords.\n\n**Try:** turn **Timbre** on MACRO: up is plucking near the bridge, down is over the sound hole.',
    patch: played([string(0.3, 0.66)], 'string.out>vca.in', { amp: DAMPED, gain: 2, level: 0.62, fx: [ROOM], v8: true }),
  },
  {
    name: 'Jazz guitar', category: 'Keys & plucks', gm: 27,
    desc: 'An electric guitar with its tone knob turned down: dark, smooth and close, with a touch of CHORUS.\n\n**Play:** rich chords, softly, or a melody in octaves.\n\n**Try:** turn **Cutoff** on VCF to open the tone.',
    patch: played([string(0.42, 0.7), ['vcf', 'vcf', { cutoff: 2000, res: 0.12 }]], 'string.out>vcf.in vcf.lpf>vca.in', { amp: DAMPED, gain: 2, level: 2, fx: [CHORUS], v8: true }),
  },
  {
    name: 'Clean guitar', category: 'Keys & plucks', gm: 28,
    desc: 'A bright electric guitar straight into a clean amplifier, with the wide CHORUS of the 1980s.\n\n**Play:** picked chords that ring into each other.\n\n**Try:** turn **Mix** on CHORUS down for a plain, dry guitar.',
    patch: played([string(0.72, 0.74, 0.04)], 'string.out>vca.in', { amp: DAMPED, gain: 2, level: 0.9, fx: [['chorus', 'chorus', { rate: 0.9, depth: 0.5, fb: 0.1, mix: 0.5 }]], v8: true }),
  },
  {
    name: 'Muted guitar', category: 'Keys & plucks', gm: 29,
    desc: 'Strings damped with the side of the hand: a short, dry chug with hardly any ring.\n\n**Play:** a steady rhythm on one or two low notes.\n\n**Try:** turn **Morph** on MACRO to lift the hand.',
    patch: played([string(0.5, 0.2)], 'string.out>vca.in', { amp: [0.001, 0.35, 0.1, 0.06], gain: 2, level: 0.57 }),
  },
  {
    name: 'Overdriven guitar', category: 'Keys & plucks', gm: 30,
    desc: 'A guitar into a valve amplifier that is turned up: hard notes and chords break up, soft ones stay cleaner.\n\nAll the strings go through one amplifier, as they do on stage, so chords growl more than single notes.\n\n**Try:** turn **Drive** on FOLD.',
    patch: played([string(0.55, 0.86, 0.02), amplifier(0.42, 3600)], 'string.out>vca.in', { amp: DAMPED, level: 1.4, fx: [ROOM], from: 'volume.out' }),
  },
  {
    name: 'Distortion guitar', category: 'Keys & plucks', gm: 31,
    desc: 'A wall of sound: strings driven so hard that they hardly fade, then a dark loudspeaker that takes off the fizz.\n\n**Play:** two notes a fifth apart, low down.\n\n**Try:** turn **Cutoff** on the last VCF to change the loudspeaker.',
    patch: played([string(0.6, 0.95, 0.02), amplifier(0.8, 2700, 0.19)], 'string.out>vca.in', { amp: [0.001, 0.01, 1, 0.12], level: 1.6, fx: [ROOM], from: 'volume.out' }),
  },
  {
    name: 'Guitar harmonics', category: 'Keys & plucks', gm: 32,
    desc: 'A string touched lightly in the middle as it is plucked: it sounds an octave higher, thin and clear, and rings for long.\n\n**Play:** a few notes, and let them ring.',
    patch: played([string(0.8, 0.86, 0, 12), ['svf', 'svf', { cutoff: 380, res: 0 }]], 'string.out>svf.in svf.hp>vca.in', { amp: [0.001, 0.01, 1, 0.8], level: 0.95, fx: [ROOM], v8: true }),
  },
  {
    name: 'Acoustic bass', category: 'Bass', gm: 33,
    desc: 'The double bass of a jazz trio: a thick, dark string and the thump of the finger that lets it go.\n\n**Play:** a walking line, one note on each beat.',
    patch: played([string(0.2, 0.62), struck('deep', 0, 0.9, 0.5), puff(0.12, [0.002, 0.05, 0, 0.05], 'pink')], 'string.out>vca.in', { amp: [0.004, 0.01, 1, 0.15], level: 0.93, oct: -2 }),
  },
  {
    name: 'Finger bass', category: 'Bass', gm: 34,
    desc: 'An electric bass played with the fingers, round and even. A sine at the same pitch gives the string its weight.\n\n**Try:** turn **Timbre** on MACRO for a duller or a brighter string.',
    patch: played([string(0.36, 0.72), struck('deep', 0, 1.6, 0.45)], 'string.out>vca.in', { amp: [0.002, 0.01, 1, 0.12], level: 0.8, oct: -2 }),
  },
  {
    name: 'Picked bass', category: 'Bass', gm: 35,
    desc: 'An electric bass played with a pick: a click at the start, and a bright, wiry string after it.\n\n**Play:** driving eighth notes.',
    patch: played([string(0.7, 0.72, 0.06), struck('deep', 0, 1.2, 0.35), puff(0.2, [0.001, 0.012, 0, 0.012])], 'string.out>vca.in', { amp: [0.001, 0.01, 1, 0.1], level: 0.67, oct: -2 }),
  },
  {
    name: 'Fretless bass', category: 'Bass', gm: 36,
    desc: 'A bass without frets: notes swell a little and sing, with vibrato from the finger. The filter opens and closes on each note for its “mwah”.\n\n**Play:** slow, high lines.\n\n**Try:** turn **Res** on VCF for more of the singing.',
    patch: played([['vco', 'vco', { ...BENT }], vibrato(['vco'], 9, 4.6), ['soft', 'vca', { level: 0.3 }], ['vcf', 'vcf', { cutoff: 190, res: 0.35, cv: 0.24 }]],
      'keys.pv>vco.voct vco.tri>vcf.in vco.saw>soft.in soft.out>vcf.in env.env>vcf.cutoff vcf.lpf>vca.in', { amp: [0.03, 1.6, 0.4, 0.14], level: 0.52, oct: -2 }),
  },
  {
    name: 'Slap bass', category: 'Bass', gm: 37,
    desc: 'The thumb strikes the string against the neck: a hard, bright start that a filter closes at once, over a full low note.\n\n**Play:** short notes on the beat, with *Popped bass* between them.\n\n**Try:** turn **Cut CV** on VCF for more or less slap.',
    patch: played([string(0.85, 0.68, 0.05), struck('deep', 0, 0.8, 0.5), ['snap', 'adsr', adsr([0.001, 0.14, 0, 0.1])], ['vcf', 'vcf', { cutoff: 600, res: 0.25, cv: 0.38 }]],
      'string.out>vcf.in keys.pg>snap.gate snap.env>vcf.cutoff vcf.lpf>vca.in', { amp: [0.001, 0.01, 1, 0.08], level: 0.94, oct: -2 }),
  },
  {
    name: 'Popped bass', category: 'Bass', gm: 38,
    desc: 'A string pulled up and let go, so that it snaps back: brighter, thinner and shorter than *Slap bass*.\n\n**Play:** an octave above the thumb’s notes.',
    patch: played([string(0.95, 0.52, 0.12), ['svf', 'svf', { cutoff: 130, res: 0.2 }], struck('deep', 0, 0.35, 0.3), puff(0.3, [0.001, 0.015, 0, 0.015])],
      'string.out>svf.in svf.hp>vca.in', { amp: [0.001, 0.8, 0.2, 0.06], level: 0.66, oct: -2 }),
  },
  {
    name: 'Viola', category: 'Pads & strings', gm: 42,
    desc: 'Darker and calmer than a violin: two saws through a body that favours its middle, with a little vibrato.\n\n**Play:** a slow melody in the middle of the keyboard.',
    patch: played([saws('tone'), vibrato(['vco1', 'vco2'], 9, 5.1), body(620, 0.15, 0.4, 2300)], '', { amp: [0.09, 0.4, 0.85, 0.25], level: 0.66, fx: [['chorus', 'chorus', { rate: 0.5, depth: 0.4, fb: 0, mix: 0.35 }], ROOM] }),
  },
  {
    name: 'Contrabass', category: 'Pads & strings', gm: 44,
    desc: 'The lowest of the strings, bowed: slow to speak, dark and broad.\n\n**Play:** long notes under the other strings.\n\n**Try:** turn **A** on ADSR down for shorter bow strokes.',
    patch: played([saws('tone', 0.05), vibrato(['vco1', 'vco2'], 6, 4.4), body(240, 0.15, 0.45, 900)], '', { amp: [0.13, 0.5, 0.85, 0.3], level: 0.4, fx: [ROOM], oct: -2 }),
  },
  {
    name: 'Tremolo strings', category: 'Pads & strings', gm: 45,
    desc: 'A string section with trembling bows: the LFO and RING make the loudness flutter, for tension and mystery.\n\n**Play:** a quiet chord that grows.\n\n**Try:** turn **Rate** on LFO for faster or slower bows.',
    patch: played([saws('vcf', 0.11), ['vcf', 'vcf', { cutoff: 2500, res: 0.08 }], ['bows', 'lfo', { rate: 10.5, amp: 1 }], ['ring', 'ring', { mix: 0.32 }]],
      'vcf.lpf>vca.in vel.out>ring.a bows.tri>ring.b', { amp: [0.14, 0.4, 0.85, 0.5], level: 0.67, fx: [['chorus', 'chorus', { rate: 0.5, depth: 0.6, mix: 0.5 }], ['plate', 'plate', { dry: 1, wet: 0.35, size: 0.7, decay: 0.55 }]], from: 'ring.out' }),
  },
  {
    name: 'Pizzicato strings', category: 'Pads & strings', gm: 46,
    desc: 'A string section plucked with the fingers: short, round notes in a hall.\n\n**Play:** light, tiptoeing lines.\n\n**Try:** turn **Morph** on MACRO for a longer ring.',
    patch: played([string(0.34, 0.24), struck('wood', 0, 0.22, 0.25)], 'string.out>vca.in', { amp: [0.001, 0.01, 1, 0.4], gain: 1.3, level: 1, fx: [['plate', 'plate', { dry: 1, wet: 0.35, size: 0.7, decay: 0.5 }]] }),
  },
  {
    name: 'Timpani', category: 'Drums & percussion', gm: 48,
    desc: 'Kettledrums: large skins with a clear pitch. Four sines stand for the ways the skin swings, and a soft puff of noise for the felt stick.\n\n**Play:** low, and repeat a note quickly for a roll.',
    patch: played([struck('skin', 0, 1.7, 0.8), struck('fifth', 7.02, 1.1, 0.4), struck('octave', 11.9, 0.7, 0.25), struck('tenth', 15.4, 0.4, 0.15), puff(0.45, [0.002, 0.07, 0, 0.07], 'pink')], '',
      { amp: [0.001, 0.01, 1, 1.7], level: 0.53, fx: [HALL], oct: -1 }),
  },
  {
    name: 'Phaser strings', category: 'Pads & strings', gm: 52,
    desc: 'The string machine of the 1970s: two saws through CHORUS in Phaser mode, which turns slowly inside every chord.\n\n**Play:** long chords.\n\n**Try:** turn **Rate** on CHORUS.',
    patch: played([saws('vcf', 0.09), ['vcf', 'vcf', { cutoff: 3200, res: 0.05 }]], 'vcf.lpf>vca.in', { amp: [0.25, 0.4, 0.85, 0.9], level: 0.6, fx: [['chorus', 'chorus', { mode: 2, rate: 0.22, depth: 0.7, fb: 0.45, mix: 0.5 }]] }),
  },
  {
    name: 'Voice oohs', category: 'Pads & strings', gm: 54,
    desc: 'A choir with round lips: the “aah” sample through a dark filter becomes an “ooh”.\n\n**Play:** soft chords behind a melody.\n\n**Try:** turn **Cutoff** on VCF up to open the mouths.',
    patch: played([['smp', 'sampler', { loop: 1, rel: 1, level: 1 }, 'builtin:vox'], ['vcf', 'vcf', { cutoff: 900, res: 0.2 }]],
      'keys.pv>smp.voct keys.pg>smp.gate smp.out>vcf.in vcf.lpf>vca.in', { amp: [0.16, 0.4, 0.9, 0.5], level: 1.6, fx: [['plate', 'plate', { dry: 1, wet: 0.35, size: 0.7, decay: 0.55 }]] }),
  },
  {
    name: 'Synth voice', category: 'Pads & strings', gm: 55,
    desc: 'A voice from a machine: MACRO’s Vowel model holds one vowel, with vibrato.\n\n**Try:** turn **Timbre** on MACRO to go through A, E, I, O and U.',
    patch: played([['voice', 'macro', { model: 7, harm: 0.5, timbre: 0.08, morph: 0.12, fmcv: 0.05 }], ['lfo', 'lfo', { rate: 5.3, amp: 0.04 }]],
      'keys.pv>voice.voct lfo.sin>voice.fm voice.out>vca.in', { amp: [0.08, 0.3, 0.9, 0.35], level: 0.49, fx: [['chorus', 'chorus', { rate: 0.6, depth: 0.5, fb: 0, mix: 0.45 }], ROOM] }),
  },
  {
    name: 'Orchestra hit', category: 'Pads & strings', gm: 56,
    desc: 'The whole orchestra on one short, loud note: saws over three octaves and a burst of noise in a big hall. It was on every dance record around 1985.\n\n**Play:** single stabs.\n\n**Try:** turn **D** on ADSR for a longer hit.',
    patch: played([['low', 'vco', { freq: -12 }], saws('vcf', 0.12), ['top', 'vco', { freq: 12, fine: -0.08 }], ['vcf', 'vcf', { cutoff: 700, res: 0.1, cv: 0.35 }], puff(0.5, [0.001, 0.12, 0, 0.1], 'white', 'vcf')],
      'keys.pv>low.voct low.saw>vcf.in keys.pv>top.voct top.saw>vcf.in env.env>vcf.cutoff vcf.lpf>vca.in', { amp: [0.004, 0.55, 0, 0.35], level: 0.45, fx: [HALL] }),
  },
];
