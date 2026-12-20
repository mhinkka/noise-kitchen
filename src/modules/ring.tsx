// RING: ring modulator and bipolar VCA. Out = A × (1 − Mix + Mix × (B + Offset) / 5).
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { param, pct, port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../ui/controls';
import { moduleColor } from '../core/moduleGroups';

/** Voltage of B that multiplies A by exactly 1 at full Mix. */
const UNITY = 5;

/** Ring modulator audio: A through a gain whose value is set by B, with Web Audio nodes only. */
class RingAudio extends AudioModule {
  private readonly vca: GainNode;
  private readonly bScale: GainNode;
  private readonly offset: ConstantSourceNode;

  /** A feeds the gain; B and Offset, scaled by Mix / 5, are added to the gain's base value 1 − Mix. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.vca = this.gain(0);
    this.input('a').connect(this.vca);
    this.output('out', this.vca);
    this.bScale = this.gain(0);
    this.input('b').connect(this.bScale);
    this.offset = this.constant(0);
    this.offset.connect(this.bScale);
    this.bScale.connect(this.vca.gain);
    this.apply();
  }

  protected onParam() { this.apply(); }

  private apply() {
    const mix = this.params.mix ?? 1;
    this.smooth(this.vca.gain, 1 - mix);
    this.smooth(this.bScale.gain, mix / UNITY);
    this.smooth(this.offset.offset, this.params.offset ?? 0);
  }
}

function RingPanel() {
  return <>
    <Knobs cols={1}><K p="mix" size="lg" /><K p="offset" /></Knobs>
    <Grow />
    <PortRow><Ins cols={1}><J p="a" /><J p="b" /></Ins><Outs cols={1}><J p="out" out /></Outs></PortRow>
  </>;
}

const ring: ModuleSpec = {
  def: {
    type: 'ring', name: 'RING', full: 'Ring modulator', hp: 7, color: moduleColor('ring'), poly: true, rests: true,
    params: [
      param('mix', 'Mix', 0, 1, 1, { fmt: pct }),
      param('offset', 'Offset', -5, 5, 0, { fmt: v => (v > 0.005 ? '+' : '') + v.toFixed(2) + ' V' }),
    ],
    inputs: [port('a', 'A'), port('b', 'B')],
    outputs: [port('out', 'Out')],
  },
  doc: {
    purpose: 'Multiplies two signals for metallic, bell-like tones.',
    about: 'A ring modulator, which is also a bipolar VCA: it multiplies two signals. Two audio waves multiplied give their sum and difference frequencies instead of the originals, the metallic, bell-like or robotic sound of ring modulation. A slow wave at B makes tremolo, and because B may go negative, it can also flip A upside down, which a normal VCA cannot. At full Mix, 5 V at B passes A unchanged.',
    params: {
      mix: 'How much B acts on A. At 0, A passes unchanged; at 100%, Out is A × B / 5. In between, part of A always gets through, for gentler tremolo or ring sounds.',
      offset: 'A voltage added to B. With nothing in B it sets the gain by hand (5 V is unity, −5 V inverts); with an LFO in B it shifts the tremolo, and with audio it lets some of A through as in amplitude modulation.',
    },
    inputs: {
      a: 'The carrier: the signal being modulated.',
      b: 'The modulator: another oscillator for ring modulation, or an LFO or envelope for a bipolar VCA.',
    },
    outputs: {
      out: 'A × (1 − Mix + Mix × (B + Offset) / 5).',
    },
    usage: [
      'Patch two VCO Sines into A and B and play one of them from KEYS: the result has inharmonic, bell-like partials.',
      'Patch an LFO Sin into B and set Mix to about 50% for tremolo.',
      'Patch a voice into A and a low VCO (50–150 Hz) into B for a robot voice.',
    ],
    tips: [
      'Set the two oscillators a fifth or an octave apart for consonant results, or at odd ratios for clangorous ones.',
      'An envelope into B with Mix at 100% makes RING a VCA that can also turn the sound upside down.',
    ],
  },
  audio: RingAudio,
  Panel: RingPanel,
};

export default ring;
