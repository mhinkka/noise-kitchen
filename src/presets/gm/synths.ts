// Built-in instruments for General MIDI programs 89–128: pads, synth effects, instruments of the world, percussion and noises.
import type { Preset } from '../index';
import type { M } from '../../presetKit';
import { adsr, BENT, body, HALL, played, puff, ROOM, scoop, scooped, struck, vibrato, type Layer } from './voice';

const WIDE: M = ['chorus', 'chorus', { rate: 0.4, depth: 0.55, mix: 0.45 }];
const SKY: M = ['plate', 'plate', { dry: 0.85, wet: 0.45, size: 0.75, decay: 0.55 }];
/** Two detuned saws into `to`: the ground most pads stand on. */
const saws = (to: string, apart = 0.1, freq = 0): Layer => ({
  mods: [['vco1', 'vco', { freq }], ['vco2', 'vco', { freq, fine: apart }]],
  wires: `keys.pv>vco1.voct keys.pv>vco2.voct vco1.saw>${to}.in vco2.saw>${to}.in`,
});
/** A string of MACRO's, plucked by each key. */
const string = (timbre: number, ring: number, stiff = 0, freq = 0): Layer => ({
  mods: [['string', 'macro', { model: 11, harm: stiff, timbre, morph: ring, freq }]],
  wires: 'keys.pv>string.voct keys.pg>string.trig',
});
/** A drum skin: a sine that starts up to `fall` octaves too high and drops to its pitch as it dies away. */
const skin = (fall: number, dropTime: number, decay: number, freq = 0): Layer => ({
  mods: [['skin', 'vco', { freq, fm: fall / 10 }], ['drop', 'adsr', adsr([0.001, dropTime, 0, dropTime])], ['skine', 'adsr', adsr([0.001, decay, 0, decay])], ['skinv', 'vca']],
  wires: 'keys.pv>skin.voct keys.pg>drop.gate drop.env>skin.fm keys.pg>skine.gate skin.sin>skinv.in skine.env>skinv.cv skinv.out>vca.in',
});
/** The end of a voice whose layers have envelopes of their own: it only fades after the key. */
const OPEN = (release: number) => [0.001, 0.01, 1, release] as const;

/** The built-in instruments that stand for programs 89 to 128. Those missing here are among the other built-in instruments. */
export const GM_SYNTHS: Preset[] = [
  {
    name: 'New age pad', category: 'Pads & strings', gm: 89,
    desc: 'A glassy bell on top, a soft pad underneath: the bell dies away and leaves the chord floating.\n\n**Play:** open chords, slowly.\n\n**Try:** turn **Level** on the VCAs of the bell for more or less glass.',
    patch: played([struck('bell', 0, 2.2, 0.45), struck('glass', 24, 0.9, 0.2), saws('vcf', 0.08), ['vcf', 'vcf', { cutoff: 900, res: 0.05 }], ['swell', 'adsr', adsr([0.6, 0.5, 0.9, 1.4])], ['pad', 'vca', { level: 0.6 }]],
      'vcf.lpf>pad.in keys.pg>swell.gate swell.env>pad.cv pad.out>vca.in', { amp: OPEN(1.5), level: 0.88, fx: [WIDE, SKY] }),
  },
  {
    name: 'Warm pad', category: 'Pads & strings', gm: 90,
    desc: 'Soft, dark and slow: two saws with their top taken off, which open a little as they swell.\n\n**Play:** long chords under anything.\n\n**Try:** turn **Cutoff** on VCF for more light.',
    patch: played([saws('vcf', 0.1), ['vcf', 'vcf', { cutoff: 480, res: 0.08, cv: 0.12 }]], 'env.env>vcf.cutoff vcf.lpf>vca.in', { amp: [0.7, 0.8, 0.85, 1.5], level: 0.46, fx: [WIDE] }),
  },
  {
    name: 'Choir and strings pad', category: 'Pads & strings', gm: 92,
    desc: 'Half choir, half strings: the “aah” sample and one soft saw, blended until neither stands out.\n\n**Play:** wide chords.\n\n**Try:** turn **Level** on the VCA after VCF for more strings.',
    patch: played([['smp', 'sampler', { loop: 1, rel: 1.6, level: 0.9 }, 'builtin:vox'], ['vco', 'vco', { fine: 0.07 }], ['vcf', 'vcf', { cutoff: 1300, res: 0.05 }], ['strings', 'vca', { level: 0.35 }]],
      'keys.pv>smp.voct keys.pg>smp.gate smp.out>vca.in keys.pv>vco.voct vco.saw>vcf.in vcf.lpf>strings.in strings.out>vca.in', { amp: [0.5, 0.6, 0.9, 1.5], level: 1.6, fx: [WIDE, SKY] }),
  },
  {
    name: 'Bowed glass pad', category: 'Pads & strings', gm: 93,
    desc: 'A wet finger on the rim of a glass: pure tones a little apart from the usual ones, coming slowly out of nothing.\n\n**Play:** two or three high notes, held long.',
    patch: played([['rim', 'vco'], ['over', 'vco', { freq: 17.55, fm: 0.004 }], ['overv', 'vca', { level: 0.22 }], ['beat', 'vco', { fine: 0.06 }], ['beatv', 'vca', { level: 0.6 }], ['lfo', 'lfo', { rate: 0.3, amp: 0.6 }], puff(0.1, [0.4, 1.2, 0.1, 0.6], 'pink')],
      'keys.pv>rim.voct keys.pv>over.voct keys.pv>beat.voct lfo.sin>over.fm rim.sin>vca.in over.sin>overv.in overv.out>vca.in beat.sin>beatv.in beatv.out>vca.in', { amp: [0.9, 0.6, 0.9, 1.6], level: 0.31, fx: [SKY] }),
  },
  {
    name: 'Metallic pad', category: 'Pads & strings', gm: 94,
    desc: 'RING multiplies a triangle by a sine at an odd interval: the result has no clear key, like a gong that never fades.\n\n**Play:** one or two notes at a time.\n\n**Try:** turn **Freq** on the second VCO, slowly.',
    patch: played([['vco1', 'vco'], ['vco2', 'vco', { freq: 14.1 }], ['ring', 'ring'], ['plain', 'vca', { level: 0.35 }]],
      'keys.pv>vco1.voct keys.pv>vco2.voct vco1.tri>ring.a vco2.sin>ring.b ring.out>vca.in vco1.tri>plain.in plain.out>vca.in', { amp: [0.45, 1, 0.8, 1.8], level: 0.9, fx: [['chorus', 'chorus', { rate: 0.3, depth: 0.7, mix: 0.5 }], SKY] }),
  },
  {
    name: 'Halo pad', category: 'Pads & strings', gm: 95,
    desc: 'Voices in a slowly turning light: MACRO’s Vowel model through CHORUS in Phaser mode.\n\n**Play:** high, held chords.\n\n**Try:** turn **Timbre** on MACRO for another vowel.',
    patch: played([['voice', 'macro', { model: 7, harm: 0.55, timbre: 0.7, morph: 0.4 }]], 'keys.pv>voice.voct voice.out>vca.in', { amp: [0.6, 0.6, 0.9, 1.6], level: 0.62, fx: [['chorus', 'chorus', { mode: 2, rate: 0.18, depth: 0.75, fb: 0.4, mix: 0.5 }], SKY] }),
  },
  {
    name: 'Sweep pad', category: 'Pads & strings', gm: 96,
    desc: 'A slow wave passes through every chord: the LFO opens and closes the filter over about eight seconds.\n\n**Play:** hold a chord and wait.\n\n**Try:**\n- Turn **Rate** on LFO.\n- Turn **Res** on VCF for a sharper wave.',
    patch: played([saws('vcf', 0.11), ['lfo', 'lfo', { rate: 0.12, amp: 1 }], ['vcf', 'vcf', { cutoff: 1100, res: 0.45, cv: 0.3 }]], 'lfo.tri>vcf.cutoff vcf.lpf>vca.in', { amp: [0.5, 0.5, 0.9, 1.6], level: 0.37, fx: [WIDE] }),
  },
  {
    name: 'Rain', category: 'Pads & strings', gm: 97,
    desc: 'Drops on glass, and their echoes: short plucked sines over a pad that is hardly there.\n\n**Play:** single notes here and there.\n\n**Try:** turn **Time** and **Feedback** on DELAY.',
    patch: played([struck('drop', 12, 0.35, 0.5), struck('splash', 34.8, 0.12, 0.25), ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 700, res: 0.05 }], ['swell', 'adsr', adsr([0.5, 1.5, 0.3, 1.4])], ['pad', 'vca', { level: 0.4 }]],
      'keys.pv>vco.voct vco.saw>vcf.in vcf.lpf>pad.in keys.pg>swell.gate swell.env>pad.cv pad.out>vca.in', { amp: OPEN(1.6), level: 1.65, fx: [['dly', 'delay', { time: 0.19, fb: 0.55, mix: 0.4 }], SKY] }),
  },
  {
    name: 'Soundtrack', category: 'Pads & strings', gm: 98,
    desc: 'The opening titles of a film with a very large sky: saws a fifth apart that swell for a second or two.\n\n**Play:** one low note, then another.\n\n**Try:** turn **Attack** on ADSR for a quicker or a slower sunrise.',
    patch: played([saws('vcf', 0.09), ['fifth', 'vco', { freq: 7.02, fine: -0.05 }], ['fifthv', 'vca', { level: 0.6 }], ['vcf', 'vcf', { cutoff: 520, res: 0.15, cv: 0.2 }]],
      'keys.pv>fifth.voct fifth.saw>fifthv.in fifthv.out>vcf.in env.env>vcf.cutoff vcf.lpf>vca.in', { amp: [1.1, 1, 0.85, 1.8], level: 0.49, fx: [WIDE, SKY] }),
  },
  {
    name: 'Atmosphere', category: 'Pads & strings', gm: 100,
    desc: 'A nylon string is plucked, and a soft pad stays behind when it has gone.\n\n**Play:** broken chords, with every note held.',
    patch: played([string(0.4, 0.7), ['pluck', 'vca', { level: 2 }], ['vco', 'vco', { fine: 0.05 }], ['vcf', 'vcf', { cutoff: 800, res: 0.05 }], ['swell', 'adsr', adsr([0.5, 0.8, 0.7, 1.2])], ['pad', 'vca', { level: 0.55 }]],
      'string.out>pluck.in pluck.out>vca.in keys.pv>vco.voct vco.saw>vcf.in vcf.lpf>pad.in keys.pg>swell.gate swell.env>pad.cv pad.out>vca.in', { amp: OPEN(1.3), level: 1.19, fx: [WIDE, SKY] }),
  },
  {
    name: 'Brightness', category: 'Pads & strings', gm: 101,
    desc: 'Sharp morning light: MACRO’s FM model, bright and steady, with a sparkle at the start of every note.\n\n**Play:** chords in the middle, or one note far up.\n\n**Try:** turn **Timbre** on MACRO for a softer light.',
    patch: played([['fm', 'macro', { model: 2, harm: 0.22, timbre: 0.42, morph: 0.05 }], struck('spark', 31, 0.5, 0.25)], 'keys.pv>fm.voct fm.out>vca.in', { amp: [0.03, 1.2, 0.6, 1.2], level: 0.48, fx: [WIDE, SKY] }),
  },
  {
    name: 'Goblins', category: 'Effects & textures', gm: 102,
    desc: 'Something is moving in the dark: a pitch that wobbles and a filter that wanders, each at a speed of its own.\n\n**Play:** low, held notes.\n\n**Try:** turn **Rate** on both LFOs.',
    patch: played([['vco', 'vco', { fm: 0.012 }], ['wobble', 'lfo', { rate: 3.1, amp: 1 }], ['wander', 'lfo', { rate: 0.23, amp: 1 }], ['vcf', 'vcf', { cutoff: 700, res: 0.65, cv: 0.35 }], puff(0.15, [0.8, 1, 0.5, 1], 'pink', 'vcf')],
      'keys.pv>vco.voct wobble.tri>vco.fm vco.saw>vcf.in wander.sin>vcf.cutoff vcf.lpf>vca.in', { amp: [0.35, 0.8, 0.85, 1.4], level: 0.48, fx: [['dly', 'delay', { time: 0.42, fb: 0.5, mix: 0.35 }], SKY] }),
  },
  {
    name: 'Echo drops', category: 'Effects & textures', gm: 103,
    desc: 'Every note answers itself: a soft, short tone goes round and round in DDL-2, from side to side.\n\n**Play:** one short note, then wait.\n\n**Try:** turn **Feedback** on DDL-2 for more answers.',
    patch: played([struck('tone', 0, 0.7, 0.6), ['vco', 'vco', { fine: 0.05 }], ['vcf', 'vcf', { cutoff: 1200, res: 0.15, cv: 0.1 }]], 'keys.pv>vco.voct vco.tri>vcf.in env.env>vcf.cutoff vcf.lpf>vca.in',
      { amp: [0.02, 0.6, 0.25, 0.5], level: 1.44, fx: [['ddl', 'ddl', { mode: 1, time: 0.62, fb: 0.55, mix: 0.45 }]] }),
  },
  {
    name: 'Sci-fi', category: 'Effects & textures', gm: 104,
    desc: 'The bridge of a starship: RING makes metal of two waves while a slow LFO bends one of them, so the machinery never stands still.\n\n**Play:** a cluster of low notes.\n\n**Try:** turn **Rate** on LFO up to raise the alarm.',
    patch: played([['vco1', 'vco'], ['vco2', 'vco', { freq: 7.3, fm: 0.05 }], ['lfo', 'lfo', { rate: 0.35, amp: 0.8 }], ['ring', 'ring', { mix: 0.8 }], ['vcf', 'vcf', { cutoff: 2600, res: 0.3 }]],
      'keys.pv>vco1.voct keys.pv>vco2.voct lfo.tri>vco2.fm vco1.saw>ring.a vco2.sqr>ring.b ring.out>vcf.in vcf.lpf>vca.in', { amp: [0.15, 1, 0.7, 1.5], level: 0.94, fx: [['chorus', 'chorus', { mode: 1, rate: 0.2, depth: 0.7, fb: 0.6, mix: 0.45 }], SKY] }),
  },
  {
    name: 'Sitar', category: 'Keys & plucks', gm: 105,
    desc: 'A long string over a curved bridge that makes it buzz, which is FOLD here. A second, softer string an octave below keeps droning.\n\n**Play:** a slow melody around one note.\n\n**Try:** turn **Fold** on FOLD for more or less buzz.',
    patch: played([string(0.85, 0.82, 0.12), ['fold', 'fold', { fold: 0.34, drive: 0.1 }], ['svf', 'svf', { cutoff: 350, res: 0.1 }], ['drone', 'macro', { model: 11, harm: 0, timbre: 0.5, morph: 0.85, freq: -12 }], ['dronev', 'vca', { level: 0.6 }]],
      'string.out>fold.in fold.out>svf.in svf.hp>vca.in keys.pv>drone.voct keys.pg>drone.trig drone.out>dronev.in dronev.out>vca.in', { amp: OPEN(0.9), level: 0.3, fx: [ROOM] }),
  },
  {
    name: 'Banjo', category: 'Keys & plucks', gm: 106,
    desc: 'Strings over a drum skin: loud at once, bright, and soon over.\n\n**Play:** fast rolls over three or four notes.',
    patch: played([string(0.88, 0.42, 0.05), ['svf', 'svf', { cutoff: 480, res: 0.3 }], struck('skin', 0, 0.12, 0.35)], 'string.out>svf.in svf.hp>vca.in', { amp: OPEN(0.2), level: 0.47, gain: 1.6, fx: [ROOM] }),
  },
  {
    name: 'Shamisen', category: 'Keys & plucks', gm: 107,
    desc: 'The three-stringed lute of Japan. A big plectrum hits the string and the skin under it together, so each note begins with a slap.\n\n**Play:** sparse notes that get faster and faster.',
    patch: played([string(0.78, 0.4, 0.08), puff(0.6, [0.001, 0.025, 0, 0.02]), struck('skin', -5, 0.07, 0.6), ['svf', 'svf', { cutoff: 300, res: 0.25 }]], 'string.out>svf.in svf.hp>vca.in', { amp: OPEN(0.25), level: 0.51, gain: 1.4, fx: [ROOM] }),
  },
  {
    name: 'Koto', category: 'Keys & plucks', gm: 108,
    desc: 'Thirteen silk strings on a long wooden board: a clear pluck with a long, calm ring.\n\n**Play:** the black keys, up and down.',
    patch: played([string(0.62, 0.78, 0.02), puff(0.12, [0.001, 0.012, 0, 0.012])], 'string.out>vca.in', { amp: OPEN(1.2), level: 0.62, gain: 1.6, fx: [ROOM], v8: true }),
  },
  {
    name: 'Kalimba', category: 'Keys & plucks', gm: 109,
    desc: 'The thumb piano: metal tongues on a wooden box, played from the built-in sample.\n\n**Play:** a pattern for two thumbs, one low and one high.',
    patch: played([['smp', 'sampler', { rel: 0.8, level: 0.9 }, 'builtin:kalimba']], 'keys.pv>smp.voct keys.pg>smp.gate smp.out>vca.in', { amp: OPEN(1), level: 0.76, fx: [ROOM], v8: true }),
  },
  {
    name: 'Bagpipe', category: 'Brass & wind', gm: 110,
    desc: 'Reeds fed from a bag of air: every note is as loud as the next and there is no pause for breath. Two thin pulses, a hair apart.\n\n**Play:** a march, over a low held note.',
    patch: played([['vco', 'vco', { pw: 0.1 }], ['vco2', 'vco', { pw: 0.14, fine: 0.05 }], body(1400, 0.3, 0.4, 4800)], 'keys.pv>vco.voct keys.pv>vco2.voct vco.sqr>tone.in vco2.sqr>tone.in', { amp: [0.02, 0.05, 1, 0.04], level: 0.28, fx: [ROOM] }),
  },
  {
    name: 'Fiddle', category: 'Pads & strings', gm: 111,
    desc: 'A violin at a dance: brighter, drier and quicker than *Synth violin*, with a bite at the start of each bow.\n\n**Play:** a reel, fast.',
    patch: played([['vco', 'vco', { ...BENT }], vibrato(['vco'], 10, 5.9), body(1300, 0.25, 0.45, 4600), puff(0.25, [0.002, 0.04, 0, 0.03], 'white', 'tone')], 'keys.pv>vco.voct vco.saw>tone.in', { amp: [0.02, 0.2, 0.8, 0.09], level: 0.66, fx: [ROOM] }),
  },
  {
    name: 'Shanai', category: 'Brass & wind', gm: 112,
    desc: 'The festive oboe of India: piercing, and never quite still, as each note slides up into place.\n\n**Play:** ornaments around a long note.\n\n**Try:** turn **Attack** on the first ADSR for a slower slide.',
    patch: played([['vco', 'vco', { pw: 0.1, ...scooped(0.9) }], scoop(['vco'], 0.09), ['lfo', 'lfo', { rate: 5.8, amp: 0.3 }], body(1700, 0.4, 0.3, 5200)], 'keys.pv>vco.voct lfo.sin>vco.fm vco.sqr>tone.in', { amp: [0.02, 0.15, 0.9, 0.07], level: 0.44, fx: [ROOM] }),
  },
  {
    name: 'Tinkle bell', category: 'Keys & plucks', gm: 113,
    desc: 'A tiny bell, as on a shop door or a cat’s collar: high tones, close together, soon gone.\n\n**Play:** one note, now and then.',
    patch: played([struck('bell', 12, 1.4, 0.5), struck('second', 20.4, 0.9, 0.35), struck('third', 27.9, 0.5, 0.25)], '', { amp: OPEN(1.4), level: 0.47, fx: [ROOM], v8: true, oct: 1 }),
  },
  {
    name: 'Agogo', category: 'Drums & percussion', gm: 114,
    desc: 'The double bell of samba: two clanging tones that do not belong together, short and loud.\n\n**Play:** a pattern on two notes a fifth apart.',
    patch: played([struck('bell', 0, 0.45, 0.6), struck('clang', 6.9, 0.35, 0.5), struck('rim', 22.3, 0.12, 0.35)], '', { amp: OPEN(0.5), level: 0.78, fx: [ROOM] }),
  },
  {
    name: 'Steel drums', category: 'Keys & plucks', gm: 115,
    desc: 'Tuned dents in an oil barrel. The octave comes up a moment after the stroke, which is the sound of the steel giving way.\n\n**Play:** a calypso, with quick repeated notes for the long ones.',
    patch: played([struck('dent', 0, 0.9, 0.7), ['octave', 'vco', { freq: 12, fine: 0.03 }], ['bloom', 'adsr', adsr([0.03, 0.55, 0, 0.5])], ['octavev', 'vca', { level: 0.6 }], struck('twelfth', 19.1, 0.3, 0.3)], 'keys.pv>octave.voct keys.pg>bloom.gate octave.sin>octavev.in bloom.env>octavev.cv octavev.out>vca.in',
      { amp: OPEN(0.8), level: 0.51, fx: [ROOM] }),
  },
  {
    name: 'Woodblock', category: 'Drums & percussion', gm: 116,
    desc: 'A hollow block of wood and a stick: a knock with a pitch, and nothing after it.\n\n**Play:** a clock, on two notes.',
    patch: played([struck('knock', 12, 0.1, 0.8), struck('edge', 29.5, 0.04, 0.4), puff(0.2, [0.001, 0.008, 0, 0.008])], '', { amp: OPEN(0.2), level: 0.9, fx: [ROOM] }),
  },
  {
    name: 'Taiko drum', category: 'Drums & percussion', gm: 117,
    desc: 'The great drum of Japan: a deep skin whose pitch drops as it is struck, the slap of the stick, and the hall around it.\n\n**Play:** low, with all your weight.\n\n**Try:** turn **Decay** on the second ADSR for a longer boom.',
    patch: played([skin(0.7, 0.07, 1.3), struck('second', 9.4, 0.4, 0.3), puff(0.7, [0.001, 0.05, 0, 0.05], 'pink')], '', { amp: OPEN(1.3), level: 0.5, fx: [HALL], oct: -2 }),
  },
  {
    name: 'Melodic tom', category: 'Drums & percussion', gm: 118,
    desc: 'A set of toms tuned to the keyboard: a skin whose pitch drops a little as it is struck, and a tap of the stick.\n\n**Play:** a run downwards, two strokes on each drum.\n\n**Try:** turn **Decay** on the second ADSR for a drier or a longer tom.',
    patch: played([skin(0.35, 0.09, 0.8), struck('head', 9.4, 0.16, 0.3), puff(0.35, [0.001, 0.025, 0, 0.025], 'pink')], '', { amp: OPEN(0.8), level: 0.5, fx: [ROOM], oct: -1 }),
  },
  {
    name: 'Synth drum', category: 'Drums & percussion', gm: 119,
    desc: 'The six-sided electronic toms of the 1980s: a tone that falls a long way, with a touch of noise.\n\n**Play:** a fill from high to low.\n\n**Try:** turn **FM amt** on VCO for a deeper fall.',
    patch: played([skin(1.8, 0.35, 0.6), puff(0.25, [0.001, 0.12, 0, 0.1])], '', { amp: OPEN(0.6), level: 0.46, fx: [ROOM] }),
  },
  {
    name: 'Reverse cymbal', category: 'Effects & textures', gm: 120,
    desc: 'A cymbal played backwards: noise that rises for more than a second and stops dead.\n\n**Play:** hold the key, and let go on the first beat of the chorus.\n\n**Try:** turn **Attack** on ADSR to fit your tempo.',
    patch: played([['noise', 'noise'], ['metal', 'vco', { freq: 40.3, pw: 0.3 }], ['ring', 'ring', { mix: 0.5 }], ['vcf', 'vcf', { cutoff: 5200, res: 0.1 }]], 'keys.pv>metal.voct noise.white>ring.a metal.sqr>ring.b ring.out>vcf.in vcf.hpf>vca.in', { amp: [1.7, 0.08, 0, 0.05], level: 0.58, fx: [ROOM] }),
  },
  {
    name: 'Fret noise', category: 'Effects & textures', gm: 121,
    desc: 'Fingers sliding along wound guitar strings: a narrow band of noise that moves up and is gone.\n\n**Play:** a key between two chords.',
    patch: played([['noise', 'noise'], ['slide', 'adsr', adsr([0.13, 0.12, 0.2, 0.1])], ['svf', 'svf', { cutoff: 900, res: 0.75, cv: 0.2 }]], 'noise.white>svf.in keys.pv>svf.voct keys.pg>slide.gate slide.env>svf.cut svf.bp>vca.in', { amp: [0.03, 0.22, 0, 0.1], level: 0.66, fx: [ROOM] }),
  },
  {
    name: 'Breath noise', category: 'Effects & textures', gm: 122,
    desc: 'Someone breathing out, close to the microphone. Higher keys are smaller mouths.\n\n**Play:** a long key, softly.',
    patch: played([['noise', 'noise'], ['svf', 'svf', { cutoff: 1100, res: 0.35 }]], 'noise.pink>svf.in keys.pv>svf.voct svf.bp>vca.in', { amp: [0.18, 0.6, 0.35, 0.3], level: 1.21, gain: 1.6 }),
  },
  {
    name: 'Seashore', category: 'Effects & textures', gm: 123,
    desc: 'Waves on a beach: one LFO makes the noise come and go, and another, a little slower, moves its colour, so no two waves are alike.\n\n**Play:** hold any key.\n\n**Try:** turn **Rate** on the LFOs for a calmer sea.',
    patch: played([['noise', 'noise'], ['colour', 'lfo', { rate: 0.13, amp: 1 }], ['swell', 'lfo', { rate: 0.17, amp: 1 }], ['vcf', 'vcf', { cutoff: 900, res: 0.05, cv: 0.25 }], ['ring', 'ring', { mix: 0.42 }]], 'noise.pink>vcf.in colour.sin>vcf.cutoff vcf.lpf>ring.a swell.sin>ring.b ring.out>vca.in',
      { amp: [1, 0.5, 1, 1.8], level: 0.79, fx: [SKY] }),
  },
  {
    name: 'Bird tweet', category: 'Effects & textures', gm: 124,
    desc: 'A small bird at the window: a high sine whose pitch flutters quickly on one LFO and wanders on another.\n\n**Play:** short and long notes, mixed.\n\n**Try:** turn **Rate** on the first LFO for another bird.',
    patch: played([['vco', 'vco', { freq: 34, fm: 0.07 }], ['flutter', 'lfo', { rate: 9.5, amp: 1 }], ['mood', 'lfo', { rate: 1.7, amp: 0.7 }]], 'keys.pv>vco.voct flutter.saw>vco.fm mood.tri>vco.fm vco.sin>vca.in', { amp: [0.02, 0.35, 0.3, 0.1], level: 0.41, fx: [HALL] }),
  },
  {
    name: 'Telephone', category: 'Effects & textures', gm: 125,
    desc: 'An old telephone rings: a hammer goes back and forth between two small bells, twenty times a second.\n\n**Play:** two long rings and a pause.\n\n**Try:** turn **Rate** on LFO for a faster hammer.',
    patch: played([['bell1', 'vco', { freq: 24 }], ['bell2', 'vco', { freq: 28.1 }], ['bell2v', 'vca', { level: 0.8 }], ['hammer', 'lfo', { rate: 20, amp: 1 }], ['ring', 'ring', { mix: 0.45 }]],
      'keys.pv>bell1.voct keys.pv>bell2.voct bell1.sqr>ring.a bell2.tri>bell2v.in bell2v.out>ring.a hammer.saw>ring.b ring.out>vca.in', { amp: [0.004, 0.1, 1, 0.35], level: 0.26, fx: [ROOM] }),
  },
  {
    name: 'Helicopter', category: 'Effects & textures', gm: 126,
    desc: 'Blades beating the air: an LFO chops low noise eleven times a second.\n\n**Play:** hold any key; it comes nearer as the note swells.\n\n**Try:** turn **Rate** on LFO to land.',
    patch: played([['noise', 'noise'], ['blades', 'lfo', { rate: 11, amp: 1 }], ['vcf', 'vcf', { cutoff: 480, res: 0.25, cv: 0.2 }], ['ring', 'ring', { mix: 0.49 }]], 'noise.pink>vcf.in blades.saw>vcf.cutoff vcf.lpf>ring.a blades.saw>ring.b ring.out>vca.in',
      { amp: [0.9, 0.5, 1, 1.6], level: 0.62, gain: 1.6, fx: [ROOM] }),
  },
  {
    name: 'Applause', category: 'Effects & textures', gm: 127,
    desc: 'A full hall claps: MACRO’s Dust model throws thousands of tiny claps about, over the hush of a crowd.\n\n**Play:** hold any key, then let the applause die down.\n\n**Try:** turn **Timbre** on MACRO down for a politer audience.',
    patch: played([['claps', 'macro', { model: 10, freq: 28, harm: 0.8, timbre: 0.95, morph: 0.05 }], ['noise', 'noise'], ['svf', 'svf', { cutoff: 1500, res: 0.2 }], ['crowd', 'vca', { level: 0.2 }]], 'claps.out>vca.in noise.pink>svf.in svf.bp>crowd.in crowd.out>vca.in',
      { amp: [0.5, 0.5, 0.9, 1.8], level: 0.42, fx: [SKY] }),
  },
  {
    name: 'Gunshot', category: 'Effects & textures', gm: 128,
    desc: 'A crack and its echo from the hills: a burst of noise driven through FOLD, a falling thud, and a long PLATE.\n\n**Play:** once.',
    patch: played([puff(1.6, [0.001, 0.09, 0, 0.09], 'white', 'fold'), ['fold', 'fold', { fold: 0.1, drive: 0.6 }], ['vcf', 'vcf', { cutoff: 3800, res: 0.05 }], skin(1.5, 0.05, 0.25, -12), ['tail', 'adsr', adsr([0.001, 0.5, 0, 0.5])], ['tailv', 'vca', { level: 0.9 }]], 'fold.out>vcf.in vcf.lpf>tailv.in keys.pg>tail.gate tail.env>tailv.cv tailv.out>vca.in',
      { amp: OPEN(0.6), level: 0.57, fx: [HALL] }),
  },
];
