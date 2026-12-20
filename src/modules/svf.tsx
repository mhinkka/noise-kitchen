// SVF: multimode state-variable filter with low-pass, band-pass, high-pass and notch outputs, and V/Oct tracking.
import { AudioHost } from '../audio/AudioModule';
import { DspModule } from '../audio/DspModule';
import { SvfDsp } from '../audio/svfDsp';
import { bip, hz, param, pct, port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../ui/controls';
import { moduleColor } from '../core/moduleGroups';

const SETTINGS = ['cutoff', 'res', 'cv'];
/** Input jacks, in the processor's channel order. */
const INPUTS = ['in', 'voct', 'cut', 'res'];
/** Output jacks, in the processor's channel order. */
const OUTPUTS = ['lp', 'bp', 'hp', 'notch'];

/** Filter audio: a processor with four input and four output channels. */
class SvfAudio extends DspModule {
  /** Builds the jacks around the processor. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, SvfDsp, 'svf-filter', INPUTS.length, SETTINGS, OUTPUTS.length);
    INPUTS.forEach((p, i) => this.input(p).connect(this.dspIn, 0, i));
    OUTPUTS.forEach((p, i) => this.dspOut.connect(this.output(p, this.gain(1)), i));
  }
}

function SvfPanel() {
  return <>
    <Knobs cols={1}><K p="cutoff" size="lg" /></Knobs>
    <Knobs cols={2}><K p="res" /><K p="cv" /></Knobs>
    <Grow />
    <PortRow><Ins cols={2}><J p="in" /><J p="voct" /><J p="cut" /><J p="res" /></Ins><Outs cols={2}><J p="lp" out /><J p="bp" out /><J p="hp" out /><J p="notch" out /></Outs></PortRow>
  </>;
}

const svf: ModuleSpec = {
  def: {
    type: 'svf', name: 'SVF', full: 'Multimode filter', hp: 10, color: moduleColor('svf'), poly: true, rests: true,
    params: [
      param('cutoff', 'Cutoff', 20, 18000, 1000, { exp: true, fmt: hz }),
      param('res', 'Res', 0, 1, 0.2, { fmt: pct }),
      param('cv', 'Cut CV', -1, 1, 0, { fmt: bip }),
    ],
    inputs: [port('in', 'In'), port('voct', 'V/Oct', 'cv'), port('cut', 'Cut', 'cv'), port('res', 'Res', 'cv')],
    outputs: [port('lp', 'LP'), port('bp', 'BP'), port('hp', 'HP'), port('notch', 'Notch')],
  },
  doc: {
    purpose: 'A filter with low-pass, band-pass, high-pass and notch outputs at once.',
    about: 'A multimode state-variable filter, 12 dB per octave, with four outputs at once: low-pass keeps the lows, band-pass keeps a band around the cutoff, high-pass keeps the highs, and notch removes a narrow band. Its smoother, more open sound complements VCF. Near the top of Res it rings for a long time when struck, and at the very top it oscillates on its own as a sine wave whose pitch follows V/Oct, so it can be played as an oscillator.',
    params: {
      cutoff: 'Cutoff (or centre) frequency, 20 Hz to 18 kHz. V/Oct and Cut CV move it from here.',
      res: 'Resonance: emphasis at the cutoff. Above about 90% the filter rings when struck by a short pulse; over the last few percent it oscillates on its own at about ±4.5 V.',
      cv: 'Attenuverter for the Cut input: at +100%, 1 V raises the cutoff an octave; below the middle the CV works in reverse.',
    },
    inputs: {
      in: 'Audio to filter.',
      voct: 'Moves the cutoff exactly 1 V per octave, unscaled: patch KEYS V/Oct here so a self-oscillating filter plays in tune, or so the tone stays the same across the keyboard.',
      cut: 'Cutoff modulation from an envelope or LFO, scaled by Cut CV.',
      res: 'Control voltage added to Res: 10 V spans its whole range.',
    },
    outputs: {
      lp: 'Low-pass output.',
      bp: 'Band-pass output: a narrow, vocal band at high Res.',
      hp: 'High-pass output.',
      notch: 'Notch (band-reject) output: everything except the band around the cutoff. Sweep it for a phaser-like sound.',
    },
    usage: [
      'Patch a VCO Saw into In and try each output while turning Cutoff.',
      'Patch an LFO into Cut and turn Cut CV up, then listen to BP or Notch for a sweeping, vocal or phasing sound.',
      'Filter ping: turn Res to about 95%, patch short triggers into In and V/Oct from a sequencer: every trigger rings a pitched, decaying sine.',
    ],
    tips: [
      'Patch the LP and HP outputs to the left and right of AUDIO for a stereo split of the spectrum.',
      'With Res at the top and nothing in In, the filter is a sine oscillator: patch KEYS V/Oct into V/Oct and set Cutoff to 262 Hz (C4).',
    ],
  },
  audio: SvfAudio,
  Panel: SvfPanel,
};

export default svf;
