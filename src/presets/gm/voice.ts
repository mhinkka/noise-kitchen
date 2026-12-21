// The parts that the General MIDI instruments share: how a voice is played and ends, the layers that many of them add, and
// the effects behind them. Each instrument adds what makes its sound.
import { build, type M } from '../../presetKit';
import type { Patch } from '../../core/types';
import { OUT, SCOPE, touch } from '../parts';

/** Modules with the cables between them: a layer of a sound. Its last cable goes into the VCA with the id vca. */
export interface Layer { mods: M[]; wires: string }

/** Attack, decay, sustain and release of an ADSR, in seconds, with sustain from 0 to 1. */
export type Envelope = readonly [a: number, d: number, s: number, r: number];

/** An ADSR's knobs. */
export const adsr = ([a, d, s, r]: Envelope) => ({ a, d, s, r });

/** A sine that is struck and dies away by itself: a bar, a bell or a drawbar's click. freq: semitones above the note. */
export const struck = (id: string, freq: number, decay: number, level: number): Layer => ({
  mods: [[id, 'vco', { freq }], [`${id}e`, 'adsr', adsr([0.001, decay, 0, decay])], [`${id}v`, 'vca', { level }]],
  wires: `keys.pv>${id}.voct keys.pg>${id}e.gate ${id}.sin>${id}v.in ${id}e.env>${id}v.cv ${id}v.out>vca.in`,
});

/** A puff of noise at the start of each note: a hammer, a breath, or a bow that bites. */
export const puff = (level: number, env: Envelope, colour: 'white' | 'pink' = 'white', into = 'vca'): Layer => ({
  mods: [['noise', 'noise'], ['puffe', 'adsr', adsr(env)], ['puff', 'vca', { level }]],
  wires: `noise.${colour}>puff.in keys.pg>puffe.gate puffe.env>puff.cv puff.out>${into}.in`,
});

/** A slow wave that bends the VCOs named by a number of cents, `rate` times a second. */
export const vibrato = (vcos: readonly string[], cents: number, rate = 5.4): Layer => ({
  // The VCOs take a hundredth of the LFO, so that the knob of either can be turned with some feeling
  mods: [['lfo', 'lfo', { rate, amp: cents / 60 }]],
  wires: vcos.map(v => `lfo.sin>${v}.fm`).join(' '),
});
/** The FM knob of a VCO that `vibrato` bends. */
export const BENT = { fm: 0.01 };

/** A pitch that slides up into each note: from this many semitones below it, for about this long. Give the VCO `scooped(semis)`. */
export const scoop = (vcos: readonly string[], time: number): Layer => ({
  // The long release keeps the pitch where it is while the note dies away
  mods: [['lip', 'adsr', adsr([time, 0.01, 1, 5])]],
  wires: `keys.pg>lip.gate ${vcos.map(v => `lip.env>${v}.fm`).join(' ')}`,
});
/** The knobs of a VCO that `scoop` raises: tuned lower by what the ADSR's 10 V adds. */
export const scooped = (semis: number, freq = 0) => ({ freq: freq - semis, fm: semis / 120 });

/**
 * The body of a wind instrument or a string: SVF lets one band through, a VCA adds some of the plain sound (`dry`), and a VCF
 * takes off the top. Patch the oscillators into `tone`.
 */
export const body = (band: number, res: number, dry: number, top: number, cv = 0): Layer => ({
  mods: [['tone', 'vca'], ['svf', 'svf', { cutoff: band, res }], ['dry', 'vca', { level: dry }], ['vcf', 'vcf', { cutoff: top, res: 0.05, cv }]],
  wires: 'tone.out>svf.in svf.bp>vcf.in tone.out>dry.in dry.out>vcf.in vcf.lpf>vca.in',
});

/** The jacks of the effects, left and right. DELAY has one of each. */
const JACKS: Partial<Record<M[1], { ins: readonly string[]; outs: readonly string[] }>> = {
  chorus: { ins: ['l', 'r'], outs: ['outl', 'outr'] },
  plate: { ins: ['l', 'r'], outs: ['l', 'r'] },
  delay: { ins: ['in'], outs: ['out'] },
  ddl: { ins: ['inl', 'inr'], outs: ['outl', 'outr'] },
};
const SPEAKERS = { ins: ['l', 'r'] };

/** Cables from vel through the effects, one after the other, to AUDIO. What has one output goes into the left input, which feeds both sides. */
function through(fx: readonly M[], from: string): string {
  let outs = [from];
  const wires: string[] = [];
  for (const [id, type] of [...fx, OUT]) {
    const to = type === 'audio' ? { ...SPEAKERS, outs: [] } : JACKS[type]!;
    outs.slice(0, to.ins.length).forEach((o, i) => wires.push(`${o}>${id}.${to.ins[i]}`));
    outs = to.outs.map(o => `${id}.${o}`);
  }
  return wires.join(' ');
}

/** How a voice ends: its envelope and loudness, and what follows. */
interface Ending {
  amp: Envelope;
  /** The last VCA's Level, which makes the instruments equally loud. */
  level: number;
  /** The Level of vca, for quiet sources: up to 2. */
  gain?: number;
  /** Effects in stereo, after all voices. */
  fx?: M[];
  /** Octaves the computer keyboard is moved by, for low and high instruments. */
  oct?: number;
  /** Eight voices rather than four, for sounds that ring on. */
  v8?: boolean;
  /** Where the effects take the sound from, if not from the last VCA. */
  from?: string;
}

/**
 * An instrument that plays chords, louder for harder notes. The layers and extra cables lead into vca, which the ADSR env
 * opens; the VCA vel follows how hard each note is played.
 */
export function played(layers: readonly (Layer | M)[], wires: string, { amp, level, fx = [], gain = 1, v8, oct = 0, from = 'vel.out' }: Ending): Patch {
  const mods = layers.flatMap(l => ('mods' in l ? l.mods : [l as M]));
  return build(
    [['keys', 'keys', { oct, v8: v8 ? 1 : 0 }], ...mods, ['env', 'adsr', adsr(amp)], ['vca', 'vca', { level: gain }], touch(level), ...fx, OUT, SCOPE],
    [...layers.map(l => ('mods' in l ? l.wires : '')), wires, 'keys.pg>env.gate env.env>vca.cv vca.out>vel.in keys.pvel>vel.cv',
      through(fx, from), 'vel.out>scope.ch1 env.env>scope.ch2'].join(' '));
}

/** Rooms for the instruments that need one: a little air, and a church. */
export const ROOM: M = ['plate', 'plate', { dry: 1, wet: 0.22, size: 0.45, decay: 0.45 }];
export const HALL: M = ['plate', 'plate', { dry: 0.85, wet: 0.4, size: 0.75, decay: 0.45, predelay: 0.02, vhigh: 6000 }];
