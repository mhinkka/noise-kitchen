// Built-in instruments for heavy music, made for the example song Eisenherz: two guitars, a bass and a drum kit. Each is one of the
// General MIDI instruments, driven harder.
import { extended, withChanges, type M } from '../presetKit';
import type { Patch } from '../core/types';
import { DRUMS } from './drums';
import { GM_STRINGS } from './gm/strings';
import type { Preset } from './index';

/** The instrument that one of these starts from. */
const from = (list: readonly Preset[], name: string): Patch => {
  const p = list.find(x => x.name === name);
  if (!p) throw new Error(`No instrument to start from: ${name}`);
  return p.patch;
};

/** What makes the guitars rough: noise in the drive and under the string, and a tone that is a little different at every stroke. */
const GRIT: M[] = [['gritnoise', 'noise', { level: 0.8 }], ['gritrandom', 'sh'], ['gritvca', 'vca', { level: 0.14 }]];
const GRIT_WIRES = 'keys.gate>gritrandom.trig1 gritnoise.white>gritrandom.in2 gritrandom.out1>string.timbre gritrandom.out2>cab.cutoff gritnoise.pink>gritvca.in env.env>gritvca.cv gritvca.out>sum.i2 gritnoise.pink>fold.cv';

/** A guitar harder and brighter than Distortion guitar. own: what gives each of them a sound of its own. */
const guitar = (own: { timbre: number; fold: number; bias: number; drive: number; cutoff: number; cabDrive: number; release: number }): Patch =>
  extended(withChanges(from(GM_STRINGS, 'Distortion guitar'), {
    keys: { v8: 1 }, string: { timbre: own.timbre, tcv: 0.3 }, fold: { fold: own.fold, bias: own.bias, drive: own.drive, cvamt: 0.15 }, cab: { cutoff: own.cutoff, drive: own.cabDrive, cv: 0.07 },
    volume: { level: 0.16 }, env: { r: own.release }, plate: { wet: 0.07 },
  }), GRIT, GRIT_WIRES, 'env');

/** The built-in instruments for heavy music. */
export const METAL: Preset[] = [
  {
    name: 'Industrial guitar', category: 'Keys & plucks',
    desc: 'A hard, bright metal guitar. The strings are driven into FOLD together with a little noise, and S&H makes every stroke sound slightly different, as a pick does.\n\n' +
      '**Play:** two notes a fifth apart, low down, short and even.\n\n' +
      '**Try:**\n- turn **Drive** on FOLD for more or less dirt\n- turn **Cutoff** on the last VCF for another loudspeaker\n- put **Dark industrial guitar** on a second track with the same part, and pan them left and right\n\nHear both in the example song *Eisenherz*.',
    patch: guitar({ timbre: 0.6, fold: 0.15, bias: 0.12, drive: 0.9, cutoff: 5000, cabDrive: 0.2, release: 0.8 }),
  },
  {
    name: 'Dark industrial guitar', category: 'Keys & plucks',
    desc: 'The partner of **Industrial guitar**: a wirier string through a darker loudspeaker. It is different enough that the two sound like two players.\n\n' +
      '**Play:** the same part as Industrial guitar, on a track of its own, panned to the other side.\n\n' +
      '**Try:** turn **Fold** on FOLD up for a more broken sound.',
    patch: guitar({ timbre: 0.7, fold: 0.2, bias: 0.08, drive: 0.86, cutoff: 4400, cabDrive: 0.25, release: 0.6 }),
  },
  {
    name: 'Gritty bass', category: 'Bass',
    desc: 'A picked bass through a distortion pedal: FOLD roughens it, and a VCF stands for the loudspeaker, so that it growls without fizzing. It is heard even under loud guitars.\n\n' +
      '**Play:** driving eighth notes, one at a time.\n\n' +
      '**Try:**\n- turn **Fold** and **Drive** on FOLD for more or less growl\n- turn **Cutoff** on the last VCF up for more pick',
    patch: extended(from(GM_STRINGS, 'Picked bass'),
      [['grit', 'fold', { fold: 0.4, bias: 0.15, drive: 0.65 }], ['cab', 'vcf', { cutoff: 3000, res: 0.05 }], ['volume', 'vca', { level: 0.4 }]],
      'vel.out>grit.in grit.out>cab.in cab.lpf>volume.in volume.out>out.l', 'out'),
  },
  {
    name: 'Punchy drum kit', category: 'Drums & percussion',
    desc: 'The drum kit through COMP. It lets the start of each hit through and holds back what follows, so that the drums hit harder and sound closer together.\n\n' +
      '**Play:** press the pads, or the keys **A** to **\\\'**. **Z** and **X** move on to other drums.\n\n' +
      '**Try:**\n- turn **Attack** on COMP down for flatter, denser drums\n- turn **Threshold** down for more of it',
    patch: extended(from(DRUMS, 'GM drum kit'), [['punch', 'comp', { thresh: -14, ratio: 3, att: 0.012, rel: 0.12, makeup: 4 }]],
      'kit.l>punch.l kit.r>punch.r punch.outl>out.l punch.outr>out.r', 'out'),
  },
];
