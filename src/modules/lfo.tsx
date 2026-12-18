// LFO: low-frequency oscillator for slow modulation.
import { OscillatorBank } from '../audio/OscillatorBank';
import type { AudioHost } from '../audio/AudioModule';
import { hz, param, port, toggle, wavePorts } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { Grow, Ins, J, K, Knobs, Outs, T } from '../ui/controls';
import { moduleColor } from '../core/moduleGroups';

class LfoAudio extends OscillatorBank {
  /** LFO outputs are read as voltages (gates, offsets), so every wave spans exactly ±5 V. */
  protected static readonly fullLevelJumps = true;
  /** 0 for bipolar output, 1 to lift every wave by its own height so it never goes below 0 V. */
  private readonly offset: ConstantSourceNode;

  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.offset = this.constant(0);
    this.addToWaves(this.offset);
    this.gateInput('reset', (on, t) => { if (on) this.restart(t); });
  }

  protected onParam(k: string, v: number) {
    if (k === 'rate') this.setFrequency(v);
    else if (k === 'amp') this.setAmplitude(v);
    else if (k === 'ofst') this.smooth(this.offset.offset, v);
  }
}

function LfoPanel() {
  return <>
    <Knobs><K p="rate" /><K p="amp" /></Knobs>
    <T p="ofst" labels={['Bipolar', 'Unipolar']} />
    <Grow />
    <Ins cols={1}><J p="reset" /></Ins>
    <Outs><J p="sin" out /><J p="tri" out /><J p="saw" out /><J p="sqr" out /></Outs>
  </>;
}

const lfo: ModuleSpec = {
  def: {
    type: 'lfo', name: 'LFO', full: 'Low-freq osc', hp: 8, color: moduleColor('lfo'),
    params: [param('rate', 'Rate', 0.05, 1000, 2, { exp: true, fmt: hz }), param('amp', 'Amount', 0, 1, 1), toggle('ofst', 'Ofst')],
    inputs: [port('reset', 'Reset', 'gate')],
    outputs: wavePorts('cv'),
  },
  doc: {
    purpose: 'A slow wave that moves other knobs: vibrato, sweeps and wobbles.',
    about: 'A low-frequency oscillator. It makes repeating control voltages, mostly slow ones that move other modules over time: vibrato, filter wobble, tremolo. At its fastest it reaches the audio range for audio-rate modulation.',
    params: {
      rate: 'Speed of the cycle, from one cycle every 20 seconds up to 1000 per second. Below about 20 Hz you hear it as movement; above that it becomes audible and adds new tones to whatever it modulates.',
      amp: 'Output level. Keep it low for subtle vibrato.',
      ofst: 'Offset. Bipolar: the waves swing above and below 0 V (±5 V at full amount). Unipolar: they are lifted to stay at or above 0 V (0–10 V), for modulation that should only open a filter or a VCA, never close it.',
    },
    inputs: {
      reset: 'Restarts every wave from the beginning of its cycle when a gate or trigger rises. Patch a CLOCK output here and the LFO lines up with the beat: a filter wobble that starts on every bar, or a sweep that restarts with each note when you patch KEYS Gate.',
    },
    outputs: {
      sin: 'Smooth sine, ±5 V at full amount (0–10 V when Unipolar).',
      tri: 'Triangle: steady, linear sweeps.',
      saw: 'Sawtooth: ramps up, then drops.',
      sqr: 'Square: jumps between two values, for trills. Unipolar makes it switch between 0 and 10 V, like a gate signal.',
    },
    usage: [
      'For vibrato, patch Sin into VCO FM, set the LFO Rate to about 5 Hz, and turn up the VCO’s FM amt a little.',
      'For a filter wobble, patch an output into VCF Cut and set the VCF’s small Cut CV knob. Into VCF Res it makes the resonance pulse.',
    ],
    tips: [
      'The amount of effect is set on the receiving module: VCO FM amt, or the VCF’s Cut CV, Res CV and Drive CV.',
      'Sqr into ADSR Gate retriggers the envelope on every cycle, for rhythmic pulses without a sequencer.',
      'Patch a Unipolar LFO into VCA CV for tremolo that only dips the level, instead of cutting it off on the negative half.',
      'Audio-rate modulation: turn Rate above 50 Hz and patch into VCO FM for metallic, bell-like tones, or into VCA CV for a ring-mod-like sound.',
    ],
  },
  audio: LfoAudio,
  Panel: LfoPanel,
};

export default lfo;
