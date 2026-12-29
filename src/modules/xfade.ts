// XFADE: blends two signals, and places a sound between left and right, both by a knob and a voltage.
import { type AudioHost, AudioModule } from '../audio/AudioModule';
import { fadeTable } from '../audio/crossfade';
import { moduleColor } from '../core/moduleGroups';
import { bip, param, port, toggle } from '../core/params';
import type { ModuleSpec } from '../core/types';

/** The tables of both curves, for the side a fade leaves and the one it leads to. Never changed, so all modules share them. */
const [EQUAL, STRAIGHT] = [false, true].map(linear => [fadeTable(false, linear), fadeTable(true, linear)]);

/** Two amplifiers of which one opens as the other shuts, at every sample, so that a voltage may move them as fast as sound. */
interface Crossing { at: ConstantSourceNode; sides: GainNode[]; tables: WaveShaperNode[] }

/** Crossfader and panner audio. */
class XfadeAudio extends AudioModule {
  private readonly fade: Crossing;
  private readonly pan: Crossing;
  /** Carries the blend into the panner while its own input is empty. */
  private readonly normal: GainNode;

  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.fade = this.crossing('fcv');
    this.pan = this.crossing('pcv');
    const out = this.output('out', this.gain(1));
    ['a', 'b'].forEach((p, i) => this.input(p).connect(this.fade.sides[i]).connect(out));
    this.normal = this.gain(1);
    out.connect(this.normal);
    const from = this.input('in');
    ['l', 'r'].forEach((p, i) => {
      const side = this.output(p, this.pan.sides[i]);
      from.connect(side);
      this.normal.connect(side);
    });
  }

  /** Builds two amplifiers moved by a place from −1 to 1, to which the voltage at an input is added: 10 V goes all the way across. */
  private crossing(cv: string): Crossing {
    const at = this.constant(0), place = this.gain(1);
    at.connect(place);
    const scale = this.gain(0.2);
    this.input(cv).connect(scale).connect(place);
    const sides = [this.gain(0), this.gain(0)];
    const tables = sides.map((g, i) => {
      const table = this.own(new WaveShaperNode(this.ctx, { curve: EQUAL[i] }));
      place.connect(table).connect(g.gain);
      return table;
    });
    return { at, sides, tables };
  }

  protected onParam(k: string, v: number) {
    if (k === 'fade') this.smooth(this.fade.at.offset, v * 2 - 1);
    else if (k === 'pan') this.smooth(this.pan.at.offset, v);
    else if (k === 'lin') this.fade.tables.forEach((t, i) => { t.curve = (v >= 0.5 ? STRAIGHT : EQUAL)[i]; });
  }

  protected onPatched(p: string, on: boolean) {
    // A cable in In takes the panner over from the blend
    if (p === 'in') this.setNow(this.normal.gain, on ? 0 : 1);
  }
}

const xfade: ModuleSpec = {
  def: {
    type: 'xfade', name: 'XFADE', full: 'Crossfader and panner', hp: 8, color: moduleColor('xfade'), poly: true,
    params: [
      param('fade', 'Fade', 0, 1, 0.5, { fmt: v => (v < 0.005 ? 'A' : v > 0.995 ? 'B' : `${Math.round(v * 100)}% B`) }),
      param('pan', 'Pan', -1, 1, 0, { fmt: bip }),
      toggle('lin', 'Curve', 0, { fmt: v => (v >= 0.5 ? 'Straight' : 'Even') }),
    ],
    inputs: [port('a', 'A'), port('b', 'B'), port('fcv', 'Fade CV', 'cv'), port('in', 'In'), port('pcv', 'Pan CV', 'cv')],
    outputs: [port('out', 'Out'), port('l', 'L'), port('r', 'R')],
  },
  doc: {
    purpose: 'Fades between two sounds, and moves a sound from left to right.',
    about: 'Two tools for moving sound with a voltage. The upper half is a crossfader: Fade turns A into B, as a DJ does, and Out carries the blend. The lower half is a panner: it places a sound between left and right. While nothing is in In the panner takes the blend from above, so one XFADE can both morph and move a sound. Both work on every voice of a chord, so notes can fade and move one by one.',
    params: {
      fade: 'The blend: fully left is only A, fully right only B.',
      pan: 'Where the sound stands: fully left, the middle, or fully right.',
      lin: 'Even keeps two different sounds equally loud all the way. Straight is for blending two versions of the same sound, or voltages: with Even they would be louder in the middle.',
    },
    inputs: {
      a: 'The sound heard with Fade fully left.',
      b: 'The sound heard with Fade fully right.',
      fcv: 'Moves Fade: 10 V takes it all the way from A to B. An LFO, which goes from −5 to 5 V, sweeps all of it with Fade in the middle; an envelope does with Fade fully left.',
      in: 'The sound to place. While it is empty, the panner takes the blend from Out.',
      pcv: 'Moves Pan: 5 V takes it from the middle to the right, −5 V to the left.',
    },
    outputs: { out: 'The blend of A and B.', l: 'The left side of the panner. Patch it into AUDIO L.', r: 'The right side of the panner. Patch it into AUDIO R.' },
    usage: [
      'Morph: patch two different waves into A and B, and a slow LFO into Fade CV, so the tone drifts from one to the other.',
      'Auto-pan: patch a sound into In, an LFO into Pan CV, and L and R into AUDIO L and R.',
      'Dry and wet: patch a sound into A and the same sound through any effect into B. Fade is then a mix knob for that effect, which a voltage can turn.',
    ],
    tips: ['Patch KEYS P Vel into Fade CV with Fade fully left: soft notes play A, hard ones B.', 'S&H into Pan CV throws every note to another place.'],
  },
  audio: XfadeAudio,
};

export default xfade;
