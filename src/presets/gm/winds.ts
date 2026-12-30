// Built-in instruments for General MIDI programs 57–88: brass, reeds, pipes and synth leads.
import type { Preset } from '../index';
import type { M } from '../../presetKit';
import { adsr, BENT, body, played, puff, ROOM, scoop, scooped, vibrato, type Envelope, type Layer } from './voice';

const HALLWAY: M = ['plate', 'plate', { dry: 1, wet: 0.3, size: 0.65, decay: 0.5 }];
/** A brass tone: a saw through a filter that the breath opens a little after the note starts, which is what makes it brass. */
const brass = (cutoff: number, open: number, blow: Envelope, knobs: Record<string, number> = BENT): Layer => ({
  mods: [['vco', 'vco', knobs], ['vcf', 'vcf', { cutoff, res: 0.12, cv: open }], ['blow', 'adsr', adsr(blow)]],
  wires: 'keys.pv>vco.voct vco.saw>vcf.in keys.pg>blow.gate blow.env>vcf.cutoff',
});
/** A reed: a thin pulse and some saw, patched into the body's `tone`. */
const reed = (pw: number, saw: number): Layer => ({
  mods: [['vco', 'vco', { pw, ...BENT }], ['rasp', 'vca', { level: saw }]],
  wires: 'keys.pv>vco.voct vco.sqr>tone.in vco.saw>rasp.in rasp.out>tone.in',
});
/** A steady breath under a tone, for as long as it sounds. */
const breath = (level: number, into = 'vca'): Layer => ({
  mods: [['air', 'noise'], ['breath', 'vca', { level }]],
  wires: `air.pink>breath.in breath.out>${into}.in`,
});
/** One wave of a VCO, straight into vca. */
const tone = (wave: 'sin' | 'tri', knobs: Record<string, number> = BENT): Layer => ({ mods: [['vco', 'vco', knobs]], wires: `keys.pv>vco.voct vco.${wave}>vca.in` });

/** The built-in instruments that stand for programs 57 to 88. Those missing here are among the other built-in instruments. */
export const GM_WINDS: Preset[] = [
  {
    name: 'Trumpet', category: 'Brass & wind', gm: 57,
    desc: 'Bright and direct: the filter opens just after the note starts, as a player’s breath does, and vibrato keeps long notes alive.\n\n**Play:** fanfares, and clear melodies above the others.\n\n**Try:** turn **Cut CV** on VCF for softer or harder blowing.',
    patch: played([brass(900, 0.3, [0.05, 0.3, 0.75, 0.12]), vibrato(['vco'], 9, 5.6)], 'vcf.lpf>vca.in', { amp: [0.025, 0.2, 0.85, 0.1], level: 0.39, fx: [HALLWAY] }),
  },
  {
    name: 'Trombone', category: 'Brass & wind', gm: 58,
    desc: 'Lower and rounder than a trumpet, with a slide: each note comes up from a little below its pitch.\n\n**Play:** broad lines in the middle of the keyboard.\n\n**Try:** turn **Attack** on the second ADSR for a slower slide.',
    patch: played([brass(480, 0.32, [0.08, 0.4, 0.75, 0.15], scooped(0.6)), scoop(['vco'], 0.07)], 'vcf.lpf>vca.in',
      { amp: [0.04, 0.3, 0.85, 0.13], level: 0.43, fx: [HALLWAY], oct: -1 }),
  },
  {
    name: 'Tuba', category: 'Brass & wind', gm: 59,
    desc: 'The bass of the brass band: big, dark and a little slow.\n\n**Play:** the first and third beat of a march.',
    patch: played([brass(230, 0.28, [0.09, 0.4, 0.7, 0.15])], 'vcf.lpf>vca.in', { amp: [0.05, 0.3, 0.85, 0.13], level: 0.58, fx: [ROOM], oct: -2 }),
  },
  {
    name: 'Muted trumpet', category: 'Brass & wind', gm: 60,
    desc: 'A trumpet with a metal cone in its bell: small, sharp and far away. SVF lets only a narrow band through.\n\n**Play:** late at night.\n\n**Try:** turn **Cutoff** on SVF to move the mute.',
    patch: played([brass(2600, 0.15, [0.04, 0.3, 0.8, 0.1]), vibrato(['vco'], 10, 5.4), ['svf', 'svf', { cutoff: 1900, res: 0.45 }], ['open', 'vca', { level: 0.08 }]],
      'vcf.lpf>svf.in svf.bp>vca.in vcf.lpf>open.in open.out>vca.in', { amp: [0.025, 0.2, 0.85, 0.09], level: 0.74, fx: [HALLWAY] }),
  },
  {
    name: 'French horn', category: 'Brass & wind', gm: 61,
    desc: 'Round, noble and distant: a dark filter that opens slowly, in a large room.\n\n**Play:** long notes, or calls of a fourth and a fifth.',
    patch: played([brass(420, 0.24, [0.13, 0.5, 0.75, 0.25])], 'vcf.lpf>vca.in', { amp: [0.07, 0.3, 0.9, 0.22], level: 0.37, fx: [['plate', 'plate', { dry: 0.9, wet: 0.45, size: 0.7, decay: 0.55 }]] }),
  },
  {
    name: 'Synth brass', category: 'Brass & wind', gm: 63,
    desc: 'The polysynth brass of the 1980s: two detuned saws, and a filter that jumps open and settles.\n\n**Play:** short, proud chords.\n\n**Try:** turn **Fine** on the second VCO for a wider sound.',
    patch: played([brass(520, 0.38, [0.03, 0.45, 0.5, 0.25]), ['vco2', 'vco', { fine: 0.12 }]], 'keys.pv>vco2.voct vco2.saw>vcf.in vcf.lpf>vca.in',
      { amp: [0.008, 0.3, 0.8, 0.2], level: 0.54, fx: [['chorus', 'chorus', { rate: 0.6, depth: 0.45, mix: 0.4 }]] }),
  },
  {
    name: 'Soft synth brass', category: 'Brass & wind', gm: 64,
    desc: 'The gentle relative of *Synth brass*: the same two saws, but the filter swells instead of jumping.\n\n**Play:** slow chords under a melody.',
    patch: played([brass(360, 0.3, [0.16, 0.7, 0.6, 0.5]), ['vco2', 'vco', { fine: 0.09 }]], 'keys.pv>vco2.voct vco2.saw>vcf.in vcf.lpf>vca.in',
      { amp: [0.06, 0.4, 0.85, 0.4], level: 0.51, fx: [['chorus', 'chorus', { rate: 0.45, depth: 0.5, mix: 0.45 }]] }),
  },
  {
    name: 'Soprano sax', category: 'Brass & wind', gm: 65,
    desc: 'The highest of the saxophones, sweet and a little nasal: a pulse and a saw, a body that favours one band, and a trace of breath.\n\n**Play:** a singing melody, with vibrato on the long notes.',
    patch: played([reed(0.3, 0.5), vibrato(['vco'], 13, 5.3), body(1500, 0.3, 0.35, 4200), breath(0.05, 'tone')], '', { amp: [0.04, 0.2, 0.85, 0.1], level: 0.47, fx: [HALLWAY] }),
  },
  {
    name: 'Alto sax', category: 'Brass & wind', gm: 66,
    desc: 'The saxophone of jazz solos and pop choruses: warm, with a bite. Its body favours a lower band than the soprano’s.\n\n**Try:** turn **Cutoff** on SVF for another size of saxophone.',
    patch: played([reed(0.33, 0.6), vibrato(['vco'], 13, 5.1), body(1050, 0.3, 0.4, 3600), breath(0.07, 'tone')], '', { amp: [0.04, 0.25, 0.85, 0.1], level: 0.4, fx: [HALLWAY] }),
  },
  {
    name: 'Tenor sax', category: 'Brass & wind', gm: 67,
    desc: 'Husky and close, with more air in the tone than the alto.\n\n**Play:** a ballad, in the middle of the keyboard.\n\n**Try:** turn **Level** on the VCA after NOISE for more breath.',
    patch: played([reed(0.36, 0.7), vibrato(['vco'], 13, 4.9), body(720, 0.28, 0.42, 3000), breath(0.12, 'tone')], '', { amp: [0.045, 0.25, 0.85, 0.12], level: 0.36, fx: [HALLWAY] }),
  },
  {
    name: 'Baritone sax', category: 'Brass & wind', gm: 68,
    desc: 'The big, growling one: a low reed driven through FOLD for its rasp.\n\n**Play:** short, low riffs.\n\n**Try:** turn **Drive** on FOLD.',
    patch: played([['vco', 'vco', { pw: 0.36, ...BENT }], vibrato(['vco'], 9, 4.7), ['fold', 'fold', { fold: 0.04, drive: 0.3 }], body(460, 0.25, 0.45, 2300), breath(0.08, 'tone')],
      'keys.pv>vco.voct vco.saw>fold.in vco.sqr>fold.in fold.out>tone.in', { amp: [0.035, 0.25, 0.85, 0.1], level: 0.46, fx: [ROOM], oct: -1 }),
  },
  {
    name: 'Oboe', category: 'Brass & wind', gm: 69,
    desc: 'The instrument an orchestra tunes to: thin, clear and plaintive. A very narrow pulse goes through a body with a nose.\n\n**Play:** a slow, lonely melody.',
    patch: played([reed(0.12, 0.15), vibrato(['vco'], 9, 5.5), body(1250, 0.35, 0.3, 4500)], '', { amp: [0.035, 0.2, 0.9, 0.08], level: 0.39, fx: [HALLWAY] }),
  },
  {
    name: 'English horn', category: 'Brass & wind', gm: 70,
    desc: 'A larger oboe with a darker, sadder voice.\n\n**Play:** the same melodies as an oboe, a fifth lower.',
    patch: played([reed(0.15, 0.2), vibrato(['vco'], 9, 5.1), body(880, 0.32, 0.3, 3000)], '', { amp: [0.045, 0.2, 0.9, 0.1], level: 0.35, fx: [HALLWAY] }),
  },
  {
    name: 'Bassoon', category: 'Brass & wind', gm: 71,
    desc: 'The bass of the woodwinds, dry and a little comical when it hops: a narrow pulse in a long wooden body.\n\n**Play:** short, low notes, or a mournful line high up.',
    patch: played([reed(0.18, 0.25), body(480, 0.32, 0.3, 1900)], '', { amp: [0.035, 0.2, 0.85, 0.08], level: 0.56, fx: [ROOM], oct: -1 }),
  },
  {
    name: 'Clarinet', category: 'Brass & wind', gm: 72,
    desc: 'Hollow and smooth: a square wave, which has only every other overtone, just as a clarinet’s low notes have. The filter rounds it off.\n\n**Play:** long runs from the bottom to the top.',
    patch: played([['vco', 'vco', { ...BENT }], ['vcf', 'vcf', { cutoff: 1500, res: 0.08, cv: 0.1 }], breath(0.02, 'vcf')], 'keys.pv>vco.voct vco.sqr>vcf.in env.env>vcf.cutoff vcf.lpf>vca.in',
      { amp: [0.045, 0.2, 0.9, 0.08], level: 0.22, fx: [HALLWAY] }),
  },
  {
    name: 'Piccolo', category: 'Brass & wind', gm: 73,
    desc: 'The small flute that is heard above the whole orchestra: a clear triangle with a little breath.\n\n**Play:** quick, high runs and trills.',
    patch: played([tone('tri'), vibrato(['vco'], 9, 5.8), breath(0.03), puff(0.1, [0.004, 0.05, 0, 0.04], 'pink')], '', { amp: [0.025, 0.1, 0.9, 0.07], level: 0.3, fx: [HALLWAY], oct: 1 }),
  },
  {
    name: 'Recorder', category: 'Brass & wind', gm: 75,
    desc: 'The wooden flute of music lessons: plain and even, with hardly any breath and no vibrato.\n\n**Play:** a folk tune.',
    patch: played([tone('tri', {}), puff(0.12, [0.003, 0.04, 0, 0.03], 'pink'), breath(0.012)], '', { amp: [0.02, 0.05, 1, 0.05], level: 0.34, fx: [ROOM] }),
  },
  {
    name: 'Pan flute', category: 'Brass & wind', gm: 76,
    desc: 'Reed pipes blown across the top: every note starts with a puff of air and keeps some of it.\n\n**Play:** a slow melody over a wide valley.\n\n**Try:** turn **Level** on the first VCA for harder blowing.',
    patch: played([tone('tri'), vibrato(['vco'], 8, 4.8), puff(0.6, [0.008, 0.12, 0, 0.08], 'pink'), breath(0.07)], '', { amp: [0.035, 0.25, 0.8, 0.15], level: 0.35, fx: [['plate', 'plate', { dry: 1, wet: 0.45, size: 0.75, decay: 0.55 }]] }),
  },
  {
    name: 'Blown bottle', category: 'Brass & wind', gm: 77,
    desc: 'Air across the neck of a bottle: a sine almost hidden in breath. SVF follows the keyboard, so the air has the pitch of the note.\n\n**Play:** short, soft notes.',
    patch: played([tone('sin', {}), ['air', 'noise'], ['svf', 'svf', { cutoff: 261.6, res: 0.8 }], ['breath', 'vca', { level: 0.5 }]], 'keys.pv>svf.voct air.white>svf.in svf.bp>breath.in breath.out>vca.in',
      { amp: [0.06, 0.2, 0.8, 0.12], level: 0.33, fx: [ROOM] }),
  },
  {
    name: 'Shakuhachi', category: 'Brass & wind', gm: 78,
    desc: 'The bamboo flute of Japan: breath first, then the tone, which climbs into its pitch from below.\n\n**Play:** few notes, with silence between them.\n\n**Try:** turn **Attack** on the first ADSR for a slower climb.',
    patch: played([tone('tri', scooped(1.1)), scoop(['vco'], 0.14), puff(1, [0.01, 0.2, 0.12, 0.12], 'pink')], '', { amp: [0.07, 0.4, 0.8, 0.2], level: 0.34, fx: [['plate', 'plate', { dry: 1, wet: 0.45, size: 0.75, decay: 0.55 }]] }),
  },
  {
    name: 'Whistle', category: 'Brass & wind', gm: 79,
    desc: 'Someone whistling on the way home: a bare sine with vibrato and a trace of air.\n\n**Play:** a tune everybody knows.',
    patch: played([tone('sin', scooped(0.4)), scoop(['vco'], 0.05), ['lfo', 'lfo', { rate: 5.6, amp: 0.9 }], breath(0.02)], 'lfo.sin>vco.fm', { amp: [0.04, 0.1, 0.9, 0.08], level: 0.26, fx: [HALLWAY], oct: 1 }),
  },
  {
    name: 'Ocarina', category: 'Brass & wind', gm: 80,
    desc: 'A small clay flute, round and pure, with a soft start.\n\n**Play:** a simple melody, slowly.',
    patch: played([tone('sin'), vibrato(['vco'], 6, 5), ['soft', 'vca', { level: 0.12 }], puff(0.1, [0.005, 0.06, 0, 0.05], 'pink')], 'vco.tri>soft.in soft.out>vca.in', { amp: [0.05, 0.1, 0.95, 0.1], level: 0.29, fx: [ROOM] }),
  },
  {
    name: 'Square lead', category: 'Leads', gm: 81,
    desc: 'The plain square wave of early synthesizers and video games, with a filter to take off its edge.\n\n**Play:** fast, jumping melodies.\n\n**Try:** turn **PW** on VCO for a thinner, more nasal lead.',
    patch: played([['vco', 'vco', { ...BENT }], vibrato(['vco'], 7, 5.6), ['vcf', 'vcf', { cutoff: 4200, res: 0.1 }]], 'keys.pv>vco.voct vco.sqr>vcf.in vcf.lpf>vca.in',
      { amp: [0.003, 0.1, 0.85, 0.08], level: 0.34, fx: [['dly', 'delay', { time: 0.28, fb: 0.25, mix: 0.16 }]] }),
  },
  {
    name: 'Calliope lead', category: 'Leads', gm: 83,
    desc: 'The steam organ of a fairground: whistles with plenty of steam around them. A triangle, one an octave up, and noise.\n\n**Play:** a waltz.',
    patch: played([tone('tri'), vibrato(['vco'], 7, 6), ['vco2', 'vco', { freq: 12, fine: 0.05 }], ['high', 'vca', { level: 0.4 }], puff(0.35, [0.006, 0.1, 0.15, 0.06], 'pink')], 'keys.pv>vco2.voct vco2.tri>high.in high.out>vca.in',
      { amp: [0.02, 0.1, 0.95, 0.08], level: 0.4, fx: [ROOM] }),
  },
  {
    name: 'Chiff lead', category: 'Leads', gm: 84,
    desc: 'Organ pipes begin with a short hiss, the chiff. Here a hollow square wave has one, much too loud, and becomes a synth lead.\n\n**Try:** turn **Decay** on the first ADSR for a longer hiss.',
    patch: played([['vco', 'vco', { ...BENT }], vibrato(['vco'], 6, 5.2), ['vcf', 'vcf', { cutoff: 2200, res: 0.1 }], puff(0.8, [0.001, 0.07, 0, 0.05])], 'keys.pv>vco.voct vco.sqr>vcf.in vcf.lpf>vca.in',
      { amp: [0.008, 0.2, 0.8, 0.12], level: 0.34, fx: [['dly', 'delay', { time: 0.3, fb: 0.25, mix: 0.16 }]] }),
  },
  {
    name: 'Charang lead', category: 'Leads', gm: 85,
    desc: 'Named after a small guitar of the Andes, but closer to an electric one: a saw driven through FOLD, with a plucked start.\n\n**Play:** solos, with long last notes.\n\n**Try:** turn **Fold** and **Drive** on FOLD.',
    patch: played([['vco', 'vco', { ...BENT }], vibrato(['vco'], 9, 5.6), ['fold', 'fold', { fold: 0.08, drive: 0.5, cvamt: 0.25 }], ['pluck', 'adsr', adsr([0.001, 0.3, 0.1, 0.2])], ['vcf', 'vcf', { cutoff: 1800, res: 0.2, cv: 0.2 }]],
      'keys.pv>vco.voct vco.saw>fold.in keys.pg>pluck.gate pluck.env>fold.cv pluck.env>vcf.cutoff fold.out>vcf.in vcf.lpf>vca.in',
      { amp: [0.002, 0.8, 0.6, 0.15], level: 0.32, fx: [['dly', 'delay', { time: 0.34, fb: 0.3, mix: 0.2 }]] }),
  },
  {
    name: 'Fifths lead', category: 'Leads', gm: 87,
    desc: 'Two saws a fifth apart on every key: one finger plays a power chord.\n\n**Play:** single notes. Chords get crowded.\n\n**Try:** turn **Freq** on the second VCO to a fourth or an octave.',
    patch: played([['vco', 'vco'], ['vco2', 'vco', { freq: 7.02, fine: 0.03 }], ['vcf', 'vcf', { cutoff: 1100, res: 0.2, cv: 0.22 }]], 'keys.pv>vco.voct keys.pv>vco2.voct vco.saw>vcf.in vco2.saw>vcf.in env.env>vcf.cutoff vcf.lpf>vca.in',
      { amp: [0.004, 0.4, 0.7, 0.2], level: 0.52, fx: [['chorus', 'chorus', { rate: 0.5, depth: 0.4, mix: 0.35 }]] }),
  },
  {
    name: 'Bass and lead', category: 'Leads', gm: 88,
    desc: 'Three saws over two octaves, so that one note is both the bass and the tune above it.\n\n**Play:** a riff, one note at a time.\n\n**Try:** turn **Res** on VCF up for a squelch.',
    patch: played([['vco', 'vco'], ['vco2', 'vco', { freq: -12, fine: 0.06 }], ['vco3', 'vco', { freq: 12, fine: -0.05 }], ['high', 'vca', { level: 0.5 }], ['vcf', 'vcf', { cutoff: 420, res: 0.35, cv: 0.38 }], ['snap', 'adsr', adsr([0.002, 0.35, 0.35, 0.2])]],
      'keys.pv>vco.voct keys.pv>vco2.voct keys.pv>vco3.voct vco.saw>vcf.in vco2.saw>vcf.in vco3.saw>high.in high.out>vcf.in keys.pg>snap.gate snap.env>vcf.cutoff vcf.lpf>vca.in',
      { amp: [0.002, 0.3, 0.8, 0.14], level: 0.37, oct: -1 }),
  },
];
