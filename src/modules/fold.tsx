// FOLD: wavefolder, distortion and bitcrusher, for west-coast timbres, grit and lo-fi.
import { AudioHost } from '../audio/AudioModule';
import { DspModule } from '../audio/DspModule';
import { FoldDsp } from '../audio/foldDsp';
import { bip, hz, param, port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../ui/controls';
import { moduleColor } from '../core/moduleGroups';

const SETTINGS = ['fold', 'bias', 'drive', 'bits', 'rate', 'cvamt'];

/** Wavefolder audio: a processor with the signal and Fold CV as inputs and one output. */
class FoldAudio extends DspModule {
  /** Builds the jacks around the processor. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, FoldDsp, 'wavefolder', 2, SETTINGS);
    this.input('in').connect(this.dspIn, 0, 0);
    this.input('cv').connect(this.dspIn, 0, 1);
    this.dspOut.connect(this.output('out', this.gain(1)), 0);
  }
}

function FoldPanel() {
  return <>
    <Knobs><K p="fold" size="lg" /><K p="bias" /></Knobs>
    <Knobs cols={3}><K p="drive" size="sm" /><K p="bits" size="sm" /><K p="rate" size="sm" /></Knobs>
    <Knobs cols={1}><K p="cvamt" size="sm" /></Knobs>
    <Grow />
    <PortRow><Ins><J p="in" /><J p="cv" /></Ins><Outs cols={1}><J p="out" out /></Outs></PortRow>
  </>;
}

const fold: ModuleSpec = {
  def: {
    type: 'fold', name: 'FOLD', full: 'Wavefolder and crusher', hp: 9, color: moduleColor('fold'), poly: true, rests: true,
    params: [
      param('fold', 'Fold', 0, 1, 0.3),
      param('bias', 'Bias', -1, 1, 0, { fmt: bip }),
      param('drive', 'Drive', 0, 1, 0),
      param('bits', 'Bits', 1, 16, 16, { step: 1, fmt: v => (v >= 16 ? 'Off' : Math.round(v) + ' bit') }),
      param('rate', 'Rate', 300, 48000, 48000, { exp: true, fmt: v => (v >= 44000 ? 'Off' : hz(v)) }),
      param('cvamt', 'CV amount', -1, 1, 0.5, { fmt: bip }),
    ],
    inputs: [port('in', 'In'), port('cv', 'Fold CV', 'cv')],
    outputs: [port('out', 'Out')],
  },
  doc: {
    purpose: 'Adds harmonics: wavefolding, distortion and bit crushing.',
    about: 'Three ways to add harmonics, in a row. Fold is a wavefolder, the heart of west-coast synthesis: instead of clipping a loud wave, it folds the peaks back down, so a simple sine or triangle gains bright, shifting overtones. Patch an envelope into Fold CV and every note sweeps its brightness, like a filter but with a hollow, metallic character. Drive adds warm saturation through to fuzz. Bits and Rate are a bitcrusher: fewer bits make the sound grainy, a lower rate makes it buzzy and lo-fi, like an old sampler or a game console.',
    params: {
      fold: 'How far the signal is amplified before folding. At 0 it passes unchanged; turn it up and the wave folds over more and more times, getting brighter.',
      bias: 'Adds an offset before folding, so the top and bottom fold differently. Off-centre settings add even harmonics, a reedier sound.',
      drive: 'Saturation after the folder: soft and warm at first, square-ish fuzz at the top. The level stays about the same.',
      bits: 'Bit depth. Off at 16; fewer bits round the voltage to coarser steps, adding grainy noise. Below 4 it is harsh.',
      rate: 'Sample rate reduction. Off at the top; lower rates hold each value longer, adding metallic, aliased tones.',
      cvamt: 'How much Fold CV moves Fold: 10 V across the whole range at 100%. Negative values make the CV fold less.',
    },
    inputs: {
      in: 'The sound to process. Simple waves such as Sin or Tri show folding best.',
      cv: 'Control voltage for Fold, scaled by CV amount. Patch an envelope here for brightness that follows each note.',
    },
    outputs: {
      out: 'The folded, driven and crushed sound.',
    },
    usage: [
      'West-coast pluck: VCO Tri into In, an ADSR into Fold CV and the same ADSR into a VCA after it. Set Fold low and let the envelope do the work.',
      'Grit: raise Drive on a bass or a drum loop.',
      'Lo-fi: set Bits to about 6 and Rate to a few kHz on drums or a pad.',
    ],
    tips: [
      'An LFO on Fold CV gives slow, evolving movement on a held note.',
      'Folding a sine makes a softer sound than folding a saw, which is already bright.',
      'Very high Fold settings on loud signals can sound like noise; turn the sound down before FOLD with an ATTEN.',
    ],
  },
  audio: FoldAudio,
  Panel: FoldPanel,
};

export default fold;
