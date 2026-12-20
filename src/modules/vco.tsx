// VCO: voltage-controlled oscillator with four waveforms, pulse width and hard sync.
import { AudioHost } from '../audio/AudioModule';
import { DspModule } from '../audio/DspModule';
import { VcoDsp } from '../audio/vcoDsp';
import { C4, hz, param, port, wavePorts } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { Grow, Ins, J, K, Knobs, Outs } from '../ui/controls';
import { moduleColor } from '../core/moduleGroups';

/** Input jacks, in the processor's channel order. */
const INPUTS = ['voct', 'fm', 'pw', 'sync'];
/** Output jacks, in the processor's channel order. */
const OUTPUTS = ['sin', 'tri', 'saw', 'sqr'];

class VcoAudio extends DspModule {
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, VcoDsp, 'vco-blep', INPUTS.length, ['fm', 'pw', 'pwm'], OUTPUTS.length);
    INPUTS.forEach((p, i) => this.input(p).connect(this.dspIn, 0, i));
    OUTPUTS.forEach((p, i) => this.dspOut.connect(this.output(p, this.gain(1)), i));
  }

  private base() { return C4 * 2 ** ((this.params.freq + this.params.fine) / 12); }

  protected onParam(k: string, v: number) {
    super.onParam(k, v);
    if (k === 'freq' || k === 'fine') this.setDsp({ hz: this.base() });
  }

  protected onOutputPatched(port: string, on: boolean) { if (port === 'sin') this.setDsp({ sine: on ? 1 : 0 }); }

  protected onDspReady() { this.setDsp({ hz: this.base(), sine: this.isOutputPatched('sin') ? 1 : 0 }); }
}

function VcoPanel() {
  return <>
    <Knobs cols={1}><K p="freq" size="lg" /></Knobs>
    <Knobs cols={4}><K p="fine" size="sm" /><K p="fm" size="sm" /><K p="pw" size="sm" /><K p="pwm" size="sm" /></Knobs>
    <Grow />
    <Ins cols={4}><J p="voct" /><J p="fm" /><J p="pw" /><J p="sync" /></Ins>
    <Outs cols={4}><J p="sin" out /><J p="tri" out /><J p="saw" out /><J p="sqr" out /></Outs>
  </>;
}

const vco: ModuleSpec = {
  def: {
    type: 'vco', name: 'VCO', full: 'Oscillator', hp: 13, color: moduleColor('vco'), poly: true, rests: true,
    params: [
      param('freq', 'Freq', -48, 48, 0, { fmt: v => hz(C4 * 2 ** (v / 12)) }),
      param('fine', 'Fine', -1, 1, 0, { fmt: v => (v > 0 ? '+' : '') + Math.round(v * 100) + ' ct' }),
      param('fm', 'FM amt', 0, 1, 0),
      param('pw', 'PW', 0.02, 0.98, 0.5, { fmt: v => Math.round(v * 100) + '%' }),
      param('pwm', 'PW CV', 0, 1, 0),
    ],
    inputs: [port('voct', 'V/Oct', 'cv'), port('fm', 'FM', 'cv'), port('pw', 'PW', 'cv'), port('sync', 'Sync', 'audio')],
    outputs: wavePorts('audio'),
  },
  doc: {
    purpose: 'The basic oscillator: makes the raw tone of a voice.',
    about: 'A voltage-controlled oscillator: the sound source of a voice. It produces four classic waveforms at the same pitch. Sine is pure and soft, triangle is mellow, saw is bright and buzzy, and the pulse wave is hollow as a square and turns thin and nasal as its width narrows. Sync locks it to another oscillator for the tearing sync-lead sound. The brighter waves carry the harmonics a filter can shape.',
    params: {
      freq: 'Base pitch, shown in hertz. At the centre the oscillator plays C4 (261.6 Hz) when V/Oct is at 0 V. Each step of 12 is an octave.',
      fine: 'Fine tuning, up to one semitone either way. Detune a second VCO slightly for a fat, chorused sound.',
      fm: 'How strongly the FM input bends the pitch. With nothing patched into FM it has no effect.',
      pw: 'Pulse width of the Sqr output: how much of each cycle is high. 50% is a square wave; narrower pulses sound thinner and more nasal.',
      pwm: 'How much the PW input moves the pulse width. At full, 5 V moves it by 50%.',
    },
    inputs: {
      voct: 'Pitch control, 1 volt per octave. Patch KEYS or SEQ-8 V/Oct here so the oscillator plays notes.',
      fm: 'Frequency modulation. A slow LFO here gives vibrato; an envelope gives pitch sweeps (as in the kick drum); another audio-rate VCO gives metallic FM tones (as in the bell).',
      pw: 'Pulse-width modulation. A slow LFO here, with PW CV turned up, makes the pulse wave shimmer like a chorus: the classic PWM string sound.',
      sync: 'Hard sync. Patch another VCO here: every time that wave rises through 0 V this oscillator restarts its cycle, so it follows the other’s pitch. Sweep this VCO’s own pitch (Freq, or an envelope into FM) and the harmonics tear and sing instead of the pitch changing.',
    },
    outputs: {
      sin: 'Sine wave, ±5 V. No overtones: good for sub bass, flutes, and FM.',
      tri: 'Triangle wave, ±5 V. Soft odd harmonics.',
      saw: 'Sawtooth wave, ±5 V. Rich in every harmonic: the classic starting point for subtractive synthesis.',
      sqr: 'Pulse wave, ±5 V. At 50% width it is a square wave, with odd harmonics only, for a hollow, woody tone. The PW knob and input narrow it.',
    },
    usage: [
      'Patch KEYS V/Oct into V/Oct.',
      'Patch Saw or Sqr into a VCF input to shape it, or straight into a VCA to hear it raw.',
    ],
    tips: ['Use several outputs at once: patch Saw and Sqr into a MIX to blend them.'],
  },
  audio: VcoAudio,
  Panel: VcoPanel,
};

export default vco;
