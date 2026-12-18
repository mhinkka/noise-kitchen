// NOISE: white and pink-ish noise source.
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { param, port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { Grow, J, K, Knobs, Outs } from '../ui/controls';
import { moduleColor } from '../core/moduleGroups';

/** Output peaks of white and pink noise at full level, in volts. */
const WHITE_V = 5, PINK_V = 4;

class NoiseAudio extends AudioModule {
  private readonly white: GainNode;
  private readonly pink: GainNode;

  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    const src = this.own(new AudioBufferSourceNode(this.ctx, { buffer: this.noiseBuffer(2), loop: true }));
    // Pink-ish noise: white noise through a gentle low-pass tilt
    const tilt = this.own(new BiquadFilterNode(this.ctx, { type: 'lowshelf', frequency: 400, gain: 12 }));
    const lp = this.own(new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: 2500, Q: -6 }));
    this.white = this.output('white', this.gain(WHITE_V));
    this.pink = this.output('pink', this.gain(PINK_V));
    src.connect(this.white);
    src.connect(tilt).connect(lp).connect(this.pink);
  }

  protected onParam(_k: string, v: number) {
    this.smooth(this.white.gain, v * WHITE_V);
    this.smooth(this.pink.gain, v * PINK_V);
  }

  /** A buffer of white noise, `seconds` long, for looping. */
  private noiseBuffer(seconds: number) {
    const len = this.ctx.sampleRate * seconds;
    const buf = new AudioBuffer({ length: len, sampleRate: this.ctx.sampleRate });
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }
}

function NoisePanel() {
  return <>
    <Knobs cols={1}><K p="level" /></Knobs>
    <Grow />
    <Outs cols={1}><J p="white" out /><J p="pink" out /></Outs>
  </>;
}

const noise: ModuleSpec = {
  def: {
    type: 'noise', name: 'NOISE', full: 'Noise source', hp: 6, color: moduleColor('noise'),
    params: [param('level', 'Level', 0, 1, 1)],
    inputs: [],
    outputs: [port('white', 'White'), port('pink', 'Pink')],
  },
  doc: {
    purpose: 'Hiss and random signal, for wind, percussion and random modulation.',
    about: 'A noise source: random signal containing every frequency. It is the raw material for percussion, breath and wind sounds.',
    params: { level: 'Output level of both outputs.' },
    inputs: {},
    outputs: {
      white: 'White noise, equal energy at all frequencies: bright and hissy. High-pass it for hi-hats and snares.',
      pink: 'Pink-ish noise with more low end: softer and rounder, good for breath and wind.',
    },
    usage: [
      'Patch an output into a VCF, then into a VCA controlled by a short ADSR envelope.',
      'Mix a little pink noise in with a VCO for breathy wind instruments, as in the Flute preset.',
    ],
  },
  audio: NoiseAudio,
  Panel: NoisePanel,
};

export default noise;
