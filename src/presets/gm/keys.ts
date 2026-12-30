// Built-in instruments for General MIDI programs 1–24: pianos, mallets and organs.
import type { Preset } from '../index';
import type { M } from '../../presetKit';
import { adsr, BENT, HALL, played, puff, ROOM, struck, vibrato } from './voice';

const PIANO = 'builtin:piano';
/** The drawbar VCAs' cables: each sine into its own, and all of them into vca. */
const drawbars = (ids: readonly string[]) => ids.map(d => `keys.pv>${d}.voct ${d}.sin>${d}v.in ${d}v.out>vca.in`).join(' ');
/** A drawbar: a steady sine some semitones above the note, and the VCA that sets how loud it is. */
const drawbar = (id: string, freq: number, level: number): M[] => [[id, 'vco', { freq }], [`${id}v`, 'vca', { level }]];

/** The built-in instruments that stand for programs 1 to 24. Those missing here are among the other built-in instruments. */
export const GM_KEYS: Preset[] = [
  {
    name: 'Bright acoustic piano', category: 'Keys & plucks', gm: 2,
    desc: 'The piano sample with its high notes brought forward: SVF keeps only the highs, and a VCA adds them to the plain sound.\n\nHarder notes get more of them, as on a real piano.\n\n**Try:** turn **Level** on the VCA after SVF for a softer or a sharper piano.',
    patch: played([['smp', 'sampler', { rel: 0.35, level: 0.85 }, PIANO], ['svf', 'svf', { cutoff: 2200, res: 0 }], ['shine', 'vca', { level: 2 }]],
      'keys.pv>smp.voct keys.pg>smp.gate smp.out>vca.in smp.out>svf.in svf.hp>shine.in keys.pvel>shine.cv shine.out>vca.in',
      { amp: [0.001, 0.01, 1, 0.5], level: 0.84, fx: [ROOM], v8: true }),
  },
  {
    name: 'Electric grand piano', category: 'Keys & plucks', gm: 3,
    desc: 'The stage piano of the 1980s: the piano sample with an electric tone from MACRO’s FM model under it, and a slow CHORUS.\n\n**Try:** turn **Timbre** on MACRO for a more metallic tone.',
    patch: played([['smp', 'sampler', { rel: 0.3, level: 0.75 }, PIANO], ['fm', 'macro', { model: 2, harm: 0, timbre: 0.36, morph: 0, decay: 0.72, color: 0.3 }], ['tone', 'vca', { level: 0.3 }]],
      'keys.pv>smp.voct keys.pg>smp.gate smp.out>vca.in keys.pv>fm.voct keys.pg>fm.trig fm.out>tone.in tone.out>vca.in',
      { amp: [0.001, 0.01, 1, 0.3], level: 1.41, fx: [['chorus', 'chorus', { rate: 0.6, depth: 0.35, fb: 0, mix: 0.35 }]], v8: true }),
  },
  {
    name: 'Honky-tonk piano', category: 'Keys & plucks', gm: 4,
    desc: 'A saloon piano that has not been tuned for years: the piano sample twice, one a little flat and one a little sharp.\n\n**Try:** turn **Pitch** on either SAMPLER to mend it, or to make it worse.',
    patch: played([['flat', 'sampler', { pitch: -0.09, rel: 0.25, level: 0.6 }, PIANO], ['sharp', 'sampler', { pitch: 0.09, rel: 0.25, level: 0.6 }, PIANO]],
      'keys.pv>flat.voct keys.pv>sharp.voct keys.pg>flat.gate keys.pg>sharp.gate flat.out>vca.in sharp.out>vca.in',
      { amp: [0.001, 0.01, 1, 0.3], level: 0.75, fx: [ROOM], v8: true }),
  },
  {
    name: 'Clavinet', category: 'Keys & plucks', gm: 8,
    desc: 'The funky keyboard with strings that are tapped: a thin pulse wave through a filter that snaps shut. The keys stop it at once, so short notes stay short.\n\n**Play:** short, busy patterns.\n\n**Try:** turn **PW** on VCO for a hollower tone.',
    patch: played([['vco', 'vco', { pw: 0.16 }], ['vcf', 'vcf', { cutoff: 520, res: 0.35, cv: 0.4 }], ['snap', 'adsr', adsr([0.001, 0.5, 0.15, 0.1])], ['svf', 'svf', { cutoff: 180, res: 0.1 }]],
      'keys.pv>vco.voct vco.sqr>vcf.in keys.pg>snap.gate snap.env>vcf.cutoff vcf.lpf>svf.in svf.hp>vca.in',
      { amp: [0.001, 1.6, 0, 0.06], level: 0.33 }),
  },
  {
    name: 'Celesta', category: 'Keys & plucks', gm: 9,
    desc: 'Small steel plates struck by felt hammers, soft and round: a sine for the plate and a quiet one two octaves up that is gone in a moment.\n\n**Play:** up high, gently.',
    patch: played([struck('bar', 0, 1.8, 0.8), struck('high', 24, 0.45, 0.22), struck('tick', 38.2, 0.06, 0.12)], '',
      { amp: [0.001, 0.01, 1, 0.9], level: 0.42, fx: [ROOM], v8: true }),
  },
  {
    name: 'Glockenspiel', category: 'Keys & plucks', gm: 10,
    desc: 'Bright steel bars that ring for a long time. The three sines lie as far apart as the tones of a plain metal bar, which is what makes them sound like one.\n\n**Play:** in the upper octaves.\n\n**Try:** turn **Decay** and **Release** on the first ADSR for how long it rings.',
    patch: played([struck('bar', 0, 3, 0.7), struck('high', 17.55, 1.2, 0.35), struck('top', 29.2, 0.35, 0.3), puff(0.05, [0.001, 0.01, 0, 0.01])], '',
      { amp: [0.001, 0.01, 1, 2.5], level: 0.39, fx: [ROOM], v8: true }),
  },
  {
    name: 'Music box', category: 'Keys & plucks', gm: 11,
    desc: 'A steel comb plucked by pins: a clear tone, a thin one far above it, and the click of the pin.\n\n**Play:** a slow tune, high up, one note at a time with a few held together.',
    patch: played([struck('comb', 0, 1.5, 0.65), struck('thin', 31.8, 0.5, 0.3), puff(0.1, [0.001, 0.015, 0, 0.015])], '',
      { amp: [0.001, 0.01, 1, 1.5], level: 0.53, fx: [['plate', 'plate', { dry: 1, wet: 0.3, size: 0.3, decay: 0.4 }]], v8: true }),
  },
  {
    name: 'Vibraphone', category: 'Keys & plucks', gm: 12,
    desc: 'Metal bars over tubes whose lids turn: the loudness of every note swells up and down. A sine and one two octaves above make the bar; the LFO and RING make the lids.\n\n**Try:**\n- Turn **Rate** on LFO for the speed of the motor.\n- Turn **Mix** on RING down to switch it off.',
    patch: played([struck('bar', 0, 3.2, 0.8), struck('high', 24, 0.9, 0.2), ['lfo', 'lfo', { rate: 5, amp: 1 }], ['lids', 'ring', { mix: 0.22 }]],
      'vel.out>lids.a lfo.sin>lids.b',
      { amp: [0.001, 0.01, 1, 0.8], level: 0.59, fx: [ROOM], v8: true, from: 'lids.out' }),
  },
  {
    name: 'Marimba', category: 'Keys & plucks', gm: 13,
    desc: 'Wooden bars, warm and short. Their makers tune the second tone two octaves above the first and the third more than an octave higher still, and so do the three sines here.\n\n**Play:** low, with fast repeated notes.\n\n**Try:** turn **Decay** on the first ADSR for harder or softer wood.',
    patch: played([struck('bar', 0, 0.75, 0.9), struck('high', 24, 0.16, 0.3), struck('tick', 39.9, 0.04, 0.15)], '',
      { amp: [0.001, 0.01, 1, 0.8], level: 0.58, fx: [ROOM] }),
  },
  {
    name: 'Xylophone', category: 'Keys & plucks', gm: 14,
    desc: 'Hard wooden bars struck with hard mallets: bright, dry and very short. Its second tone is an octave and a fifth above the first.\n\n**Play:** quick runs, high up.',
    patch: played([struck('bar', 0, 0.3, 0.7), struck('high', 19.02, 0.13, 0.45), struck('top', 34, 0.05, 0.25), puff(0.12, [0.001, 0.012, 0, 0.012])], '',
      { amp: [0.001, 0.01, 1, 0.4], level: 0.69, fx: [ROOM] }),
  },
  {
    name: 'Dulcimer', category: 'Keys & plucks', gm: 16,
    desc: 'Pairs of strings struck with small hammers. Two MACROs in the String model play each note; ATTEN sends a tiny steady voltage into the FM of one, which puts it slightly out of tune with the other.\n\n**Try:** turn **Offset 1** on ATTEN to tune the pair.',
    patch: played([['one', 'macro', { model: 11, harm: 0.05, timbre: 0.62, morph: 0.7 }], ['two', 'macro', { model: 11, harm: 0.05, timbre: 0.5, morph: 0.66, fmcv: 0.05 }], ['tuner', 'atten', { off1: 0.12 }]],
      'keys.pv>one.voct keys.pv>two.voct keys.pg>one.trig keys.pg>two.trig tuner.out1>two.fm one.out>vca.in two.out>vca.in',
      { amp: [0.001, 0.01, 1, 1.5], level: 0.53, fx: [ROOM] }),
  },
  {
    name: 'Percussive organ', category: 'Keys & plucks', gm: 18,
    desc: 'A drawbar organ with percussion: at the start of each note a high tone, an octave and a fifth up, sounds for a moment. The three steady sines are the drawbars.\n\n**Play:** short notes and quick solos.\n\n**Try:** turn **Decay** on the ADSR of the struck tone for longer percussion.',
    patch: played([...drawbar('sub', -12, 0.5), ...drawbar('main', 0, 0.6), ...drawbar('fifth', 7.02, 0.35), struck('ping', 19.02, 0.35, 0.7)],
      drawbars(['sub', 'main', 'fifth']),
      { amp: [0.004, 0.05, 1, 0.05], level: 0.53, fx: [['chorus', 'chorus', { rate: 5.8, depth: 0.12, fb: 0, mix: 0.45 }]] }),
  },
  {
    name: 'Rock organ', category: 'Keys & plucks', gm: 19,
    desc: 'A drawbar organ through a hot amplifier and a turning speaker. All the notes of a chord go into FOLD together, so its **Drive** makes them growl; a fast CHORUS turns.\n\n**Play:** big chords, held.\n\n**Try:**\n- Turn **Drive** on FOLD.\n- Turn **Rate** on CHORUS down for the slow speed.',
    patch: played([...drawbar('sub', -12, 0.6), ...drawbar('main', 0, 0.6), ...drawbar('octave', 12, 0.45), ['sum', 'mix', { l1: 0.8, master: 0.8 }], ['fold', 'fold', { fold: 0, drive: 0.38 }]],
      drawbars(['sub', 'main', 'octave']) + ' vel.out>sum.i1 sum.out>fold.in',
      { amp: [0.004, 0.05, 1, 0.06], level: 0.25, fx: [['chorus', 'chorus', { rate: 6.4, depth: 0.22, fb: 0, mix: 0.5 }]], from: 'fold.out' }),
  },
  {
    name: 'Church organ', category: 'Keys & plucks', gm: 20,
    desc: 'Pipes over four octaves in a large church. Four VCOs are its stops: a deep sine, two triangles, and a sine two octaves up. PLATE is the building.\n\n**Play:** slow chords, and let the room answer.\n\n**Try:** turn **Decay** on PLATE for a cathedral or a chapel.',
    patch: played([...drawbar('pedal', -12, 0.5), ['main', 'vco'], ['mainv', 'vca', { level: 0.55 }], ['octave', 'vco', { freq: 12, fine: 0.02 }], ['octavev', 'vca', { level: 0.45 }], ...drawbar('top', 24, 0.22)],
      drawbars(['pedal', 'top']) + ' keys.pv>main.voct keys.pv>octave.voct main.tri>mainv.in octave.tri>octavev.in mainv.out>vca.in octavev.out>vca.in',
      { amp: [0.05, 0.1, 1, 0.25], level: 0.29, fx: [HALL] }),
  },
  {
    name: 'Reed organ', category: 'Keys & plucks', gm: 21,
    desc: 'The parlour organ with pedals to pump: thin, reedy pulse waves with a gentle filter, and air that takes a moment to arrive.\n\n**Play:** hymns, in four parts.',
    patch: played([['vco1', 'vco', { pw: 0.2 }], ['vco2', 'vco', { freq: 12, fine: 0.04, pw: 0.3 }], ['high', 'vca', { level: 0.35 }], ['vcf', 'vcf', { cutoff: 1900, res: 0.1 }]],
      'keys.pv>vco1.voct keys.pv>vco2.voct vco1.sqr>vcf.in vco2.sqr>high.in high.out>vcf.in vcf.lpf>vca.in',
      { amp: [0.06, 0.1, 1, 0.12], level: 0.29, fx: [ROOM] }),
  },
  {
    name: 'Accordion', category: 'Keys & plucks', gm: 22,
    desc: 'Two reeds for every note, tuned a little apart so that they shimmer against each other: the sound of French musette. The bellows bring each note in gently.\n\n**Try:** turn **Fine** on the second VCO for a drier or a wetter tuning.',
    patch: played([['vco1', 'vco', { pw: 0.28 }], ['vco2', 'vco', { fine: 0.14, pw: 0.24 }], ['vcf', 'vcf', { cutoff: 2800, res: 0.1 }]],
      'keys.pv>vco1.voct keys.pv>vco2.voct vco1.sqr>vcf.in vco2.sqr>vcf.in vcf.lpf>vca.in',
      { amp: [0.05, 0.1, 1, 0.08], level: 0.21, fx: [ROOM] }),
  },
  {
    name: 'Harmonica', category: 'Brass & wind', gm: 23,
    desc: 'A small, nasal reed between two hands: a thin pulse through SVF, whose band-pass lets the middle through, with vibrato.\n\n**Play:** slow, bluesy lines.\n\n**Try:** turn **Cutoff** on SVF to open and close the hands.',
    patch: played([['vco', 'vco', { pw: 0.14, ...BENT }], vibrato(['vco'], 14), ['svf', 'svf', { cutoff: 1500, res: 0.25 }], ['body', 'vca', { level: 0.3 }], ['vcf', 'vcf', { cutoff: 4500, res: 0 }]],
      'keys.pv>vco.voct vco.sqr>svf.in svf.bp>vcf.in vco.sqr>body.in body.out>vcf.in vcf.lpf>vca.in',
      { amp: [0.05, 0.2, 0.85, 0.09], level: 0.53, fx: [ROOM] }),
  },
  {
    name: 'Tango accordion', category: 'Keys & plucks', gm: 24,
    desc: 'The bandoneon of the tango: two reeds an octave apart, perfectly in tune, brighter and sharper than an accordion.\n\n**Play:** short, hard chords against long, singing notes.',
    patch: played([['vco1', 'vco', { pw: 0.2 }], ['vco2', 'vco', { freq: 12, pw: 0.25 }], ['high', 'vca', { level: 0.6 }], ['vcf', 'vcf', { cutoff: 1500, res: 0.15, cv: 0.15 }]],
      'keys.pv>vco1.voct keys.pv>vco2.voct vco1.sqr>vcf.in vco2.sqr>high.in high.out>vcf.in env.env>vcf.cutoff vcf.lpf>vca.in',
      { amp: [0.02, 0.25, 0.8, 0.07], level: 0.32, fx: [ROOM] }),
  },
];
