// VCF: 24 dB low-pass and high-pass filter with drive, and CV over cutoff, resonance and drive.
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { bip, hz, param, pct, port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../ui/controls';
import { moduleColor } from '../core/moduleGroups';

/** Resonance range of the filter stages, in dB of Q: the Res knob spans it, 10 V of Res CV spans it too. */
const Q_MIN = -3, Q_RANGE = 26;
/** Drive multiplies the input by up to this much before the saturator. */
const MAX_DRIVE = 8;
/** Volts that map to ±1 at the saturator input when Drive is at zero, so ±5 V audio passes cleanly. */
const HEADROOM = 10;

/**
 * Soft-clip curve for the saturator: straight up to half scale, then bending smoothly towards ±1.
 * Audio at normal level passes unchanged with Drive at zero; more drive pushes it into the bend.
 */
function saturationCurve() {
  const n = 2049, curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = (i / (n - 1)) * 2 - 1, a = Math.abs(u);
    curve[i] = Math.sign(u) * (a <= 0.5 ? a : 0.5 + Math.tanh((a - 0.5) * 2) / 2);
  }
  return curve;
}

class VcfAudio extends AudioModule {
  private readonly filters: BiquadFilterNode[];
  private readonly resonant: BiquadFilterNode[];
  private readonly pre: GainNode;
  private readonly post: GainNode;
  private readonly cvAmt: Record<'cutoff' | 'res' | 'drive', GainNode>;

  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    // Drive: input gain into a soft saturator, then back to level
    this.pre = this.gain(1 / HEADROOM);
    this.post = this.gain(HEADROOM);
    const shaper = this.own(new WaveShaperNode(this.ctx, { curve: saturationCurve(), oversample: '2x' }));
    this.input('in').connect(this.pre).connect(shaper).connect(this.post);
    // Two cascaded biquads give a 24 dB/oct low-pass; resonance sits on the second stage.
    const l1 = this.filter('lowpass', Q_MIN), l2 = this.filter('lowpass'), h = this.filter('highpass');
    this.post.connect(l1); l1.connect(l2); this.post.connect(h);
    this.filters = [l1, l2, h];
    this.resonant = [l2, h];
    // Each CV input goes through its own attenuverter (the small knobs) to the parameter it moves
    this.cvAmt = { cutoff: this.gain(0), res: this.gain(0), drive: this.gain(0) };
    for (const k of ['cutoff', 'res', 'drive'] as const) this.input(k).connect(this.cvAmt[k]);
    for (const f of this.filters) this.cvAmt.cutoff.connect(f.detune); // 1 V = 1 octave at full amount
    for (const f of this.resonant) this.cvAmt.res.connect(f.Q); // 10 V = the whole Res range
    this.cvAmt.drive.connect(this.pre.gain); // 10 V = the whole Drive range
    this.output('lpf', l2);
    this.output('hpf', h);
  }

  protected onParam(k: string, v: number) {
    if (k === 'cutoff') for (const f of this.filters) this.smooth(f.frequency, v);
    else if (k === 'res') for (const f of this.resonant) this.smooth(f.Q, Q_MIN + v * Q_RANGE);
    else if (k === 'drive') {
      this.smooth(this.pre.gain, (1 + v * (MAX_DRIVE - 1)) / HEADROOM);
      this.smooth(this.post.gain, HEADROOM / (1 + v * 2)); // partly makes up for the louder, clipped signal
    }
    else if (k === 'cv') this.smooth(this.cvAmt.cutoff.gain, v * 1200);
    else if (k === 'rescv') this.smooth(this.cvAmt.res.gain, (v * Q_RANGE) / 10);
    else if (k === 'drivecv') this.smooth(this.cvAmt.drive.gain, (v * (MAX_DRIVE - 1)) / 10 / HEADROOM);
  }

  private filter(type: BiquadFilterType, Q?: number) {
    return this.own(new BiquadFilterNode(this.ctx, { type, Q }));
  }
}

function VcfPanel() {
  return <>
    <Knobs cols={1}><K p="cutoff" size="lg" /></Knobs>
    <Knobs><K p="res" /><K p="drive" /></Knobs>
    <Knobs cols={3}><K p="cv" size="sm" /><K p="rescv" size="sm" /><K p="drivecv" size="sm" /></Knobs>
    <Grow />
    <PortRow>
      <Ins cols={4}><J p="in" /><J p="cutoff" /><J p="res" /><J p="drive" /></Ins>
      <Outs><J p="lpf" out /><J p="hpf" out /></Outs>
    </PortRow>
  </>;
}

const vcf: ModuleSpec = {
  def: {
    type: 'vcf', name: 'VCF', full: 'Filter', hp: 14, color: moduleColor('vcf'), poly: true, rests: true,
    params: [
      param('cutoff', 'Cutoff', 20, 18000, 1200, { exp: true, fmt: hz }),
      param('res', 'Res', 0, 1, 0.2),
      param('drive', 'Drive', 0, 1, 0, { fmt: pct }),
      param('cv', 'Cut CV', -1, 1, 0, { fmt: bip }),
      param('rescv', 'Res CV', -1, 1, 0, { fmt: bip }),
      param('drivecv', 'Drive CV', -1, 1, 0, { fmt: bip }),
    ],
    inputs: [port('cutoff', 'Cut', 'cv'), port('res', 'Res', 'cv'), port('drive', 'Drive', 'cv'), port('in', 'In')],
    outputs: [port('lpf', 'LPF'), port('hpf', 'HPF')],
  },
  doc: {
    purpose: 'Shapes the tone by removing highs or lows, with a resonant peak.',
    about: 'A voltage-controlled filter. It removes frequencies from a signal. The low-pass output keeps the lows and removes the harsh treble; the high-pass output does the opposite. Sweeping the cutoff while a note plays gives the classic synth "wah".',
    params: {
      cutoff: 'The frequency where filtering starts. Lower values sound darker and duller; higher values sound brighter.',
      res: 'Resonance: boosts frequencies right at the cutoff. High settings give a squelchy, whistling peak.',
      drive: 'Input gain into a soft saturator before the filter. At zero the signal passes clean; turning it up adds warmth, then grit and distortion.',
      cv: 'Attenuverter for the Cut input. Turn it up so the incoming voltage opens the filter (1 V = 1 octave at full); below the centre it closes the filter instead.',
      rescv: 'Attenuverter for the Res input. At full, 10 V sweeps the whole resonance range; below the centre the voltage lowers resonance.',
      drivecv: 'Attenuverter for the Drive input. At full, 10 V adds the whole drive range; below the centre the voltage reduces drive.',
    },
    inputs: {
      in: 'The audio to filter, usually a VCO saw or square, a MIX, or NOISE.',
      cutoff: 'Control voltage that moves the cutoff, scaled by the small Cut CV knob. Patch ADSR Env here so each note sweeps the filter.',
      res: 'Control voltage added to the resonance, scaled by the small Res CV knob. An LFO here makes the peak pulse.',
      drive: 'Control voltage added to the drive, scaled by the small Drive CV knob. An envelope here makes notes growl as they start.',
    },
    outputs: {
      lpf: 'Low-pass output, 24 dB per octave. The usual choice for basses, leads and pads.',
      hpf: 'High-pass output. Thins a sound out; used on noise for snares and hi-hats.',
    },
    usage: [
      'Patch a VCO Saw into In and LPF into a VCA In.',
      'Patch ADSR Env into Cut and turn the small Cut CV knob up so the envelope sweeps the treble open on every note.',
      'Start with Cutoff low, then turn Cut CV and Res until you like the sweep.',
      'Turn up Drive for a warmer, dirtier tone; high Res with some Drive gives an aggressive acid sound.',
    ],
    tips: ['The ADSR’s Decay and Sustain shape the filter sweep too when the same envelope feeds Cutoff.'],
  },
  audio: VcfAudio,
  Panel: VcfPanel,
};

export default vcf;
