// PLATE: stereo plate reverb with freeze, after the controls of VCV Rack's Valley Plateau.
import type { AudioHost } from '../audio/AudioModule';
import { DspModule } from '../audio/DspModule';
import { PlateDsp } from '../audio/plateDsp';
import { hz, param, pct, port, sec, toggle } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { useAudio } from '../ui/context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow, T } from '../ui/controls';
import { moduleColor } from '../core/moduleGroups';

/** Knobs that are settings of the reverb itself; Dry and Wet are mixed outside it. */
const SETTINGS = ['predelay', 'size', 'diffusion', 'decay', 'inlow', 'inhigh', 'vlow', 'vhigh', 'mspeed', 'mdepth', 'mshape', 'freeze', 'diffin'];

/**
 * Plate reverb audio. The processor gets five channels: L, R, then the Size, Decay and Freeze
 * control voltages. The dry signal goes round it, so it is never delayed. Public for the Clear button.
 */
export class PlateAudio extends DspModule {
  private readonly dry: GainNode[];
  private readonly wet: GainNode[];
  private readonly normals: Record<'l' | 'r', GainNode>;

  /** Builds the inputs, the dry and wet paths and the outputs. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, PlateDsp, 'plate-reverb', 5, SETTINGS);
    // Each side takes its own input, or the other one while its own is empty, as on AUDIO
    const l = this.input('l'), r = this.input('r');
    const side = [this.gain(1), this.gain(1)];
    l.connect(side[0]); r.connect(side[1]);
    this.normals = { l: this.gain(1), r: this.gain(1) }; // keyed by the side they fill
    r.connect(this.normals.l).connect(side[0]);
    l.connect(this.normals.r).connect(side[1]);
    side.forEach((s, i) => s.connect(this.dspIn, 0, i));
    ['size', 'decay', 'freeze'].forEach((cv, i) => this.input(cv).connect(this.dspIn, 0, 2 + i));
    this.dry = [this.gain(), this.gain()];
    this.wet = [this.gain(), this.gain()];
    ['l', 'r'].forEach((port, i) => {
      const out = this.output(port, this.gain(1));
      side[i].connect(this.dry[i]).connect(out);
      this.dspOut.connect(this.wet[i], i).connect(out);
    });
  }

  /** Empties the reverb at once. */
  clear() { this.clearDsp(); }

  protected onParam(k: string, v: number) {
    if (k === 'dry') this.dry.forEach(g => this.smooth(g.gain, v));
    else if (k === 'wet') this.wet.forEach(g => this.smooth(g.gain, v));
    else super.onParam(k, v);
  }

  protected onPatched(port: string, on: boolean) {
    // A patched input takes over its own side, closing the copy of the other input there
    if (port === 'l' || port === 'r') this.smooth(this.normals[port].gain, on ? 0 : 1);
  }
}

function PlatePanel() {
  const audio = useAudio<PlateAudio>();
  return <>
    <Knobs cols={4}><K p="dry" /><K p="wet" /><K p="size" /><K p="decay" /></Knobs>
    <Knobs cols={4}><K p="predelay" size="sm" /><K p="diffusion" size="sm" /><K p="inlow" size="sm" /><K p="inhigh" size="sm" /></Knobs>
    <Knobs cols={5}><K p="vlow" size="sm" /><K p="vhigh" size="sm" /><K p="mspeed" size="sm" /><K p="mdepth" size="sm" /><K p="mshape" size="sm" /></Knobs>
    <div className="tgs tgs3">
      <T p="freeze" />
      <T p="diffin" labels={['Diffuse off', 'Diffuse']} />
      <button className="tg" data-tip-title="Clear" data-tip="Empties the reverb at once, cutting off the tail." onClick={() => audio()?.clear()}>Clear</button>
    </div>
    <Grow />
    <PortRow>
      <Ins cols={5}><J p="l" /><J p="r" /><J p="size" /><J p="decay" /><J p="freeze" /></Ins>
      <Outs><J p="l" out /><J p="r" out /></Outs>
    </PortRow>
  </>;
}

const plate: ModuleSpec = {
  def: {
    type: 'plate', name: 'PLATE', full: 'Plate reverb', hp: 24, color: moduleColor('plate'),
    params: [
      param('dry', 'Dry', 0, 1, 1, { fmt: pct }),
      param('wet', 'Wet', 0, 1, 0.5, { fmt: pct }),
      param('size', 'Size', 0, 1, 0.5, { fmt: pct }),
      param('decay', 'Decay', 0, 1, 0.7, { fmt: pct }),
      param('predelay', 'Pre-dly', 0, 0.5, 0, { fmt: sec }),
      param('diffusion', 'Diffuse', 0, 1, 1, { fmt: pct }),
      param('inlow', 'In LC', 10, 1000, 10, { exp: true, fmt: hz }),
      param('inhigh', 'In HC', 200, 20000, 20000, { exp: true, fmt: hz }),
      param('vlow', 'Verb LC', 10, 1000, 10, { exp: true, fmt: hz }),
      param('vhigh', 'Verb HC', 200, 20000, 8000, { exp: true, fmt: hz }),
      param('mspeed', 'Mod spd', 0.01, 10, 0.5, { exp: true, fmt: hz }),
      param('mdepth', 'Mod dep', 0, 1, 0.5, { fmt: pct }),
      param('mshape', 'Mod shp', 0, 1, 0.5, { fmt: pct }),
      toggle('freeze', 'Freeze'),
      toggle('diffin', 'Diffuse in', 1),
    ],
    inputs: [port('l', 'L'), port('r', 'R'), port('size', 'Size', 'cv'), port('decay', 'Decay', 'cv'), port('freeze', 'Freeze', 'gate')],
    outputs: [port('l', 'L'), port('r', 'R')],
  },
  doc: {
    purpose: 'A lush stereo reverb that puts the sound in a space.',
    about: 'A stereo plate reverb modelled on the classic Dattorro plate design, with the controls of a Eurorack-style plate module: pre-delay, input filters, size, decay, damping, a gently modulated tank and Freeze. It turns dry sounds into lush, shimmering spaces, from small rooms to near-endless washes.',
    params: {
      dry: 'Level of the unprocessed input in the outputs.',
      wet: 'Level of the reverb in the outputs.',
      size: 'Size of the plate: small sounds tight and metallic, large sounds vast. Turning it while the tail rings bends the pitch, as on hardware.',
      decay: 'How long the reverb lasts, from a short ambience to an almost endless tail.',
      predelay: 'Delay before the reverb starts, up to 500 ms. A little pre-delay keeps the dry attack clear of the reverb.',
      diffusion: 'How much the input is smeared before it reaches the plate. Low values let echoes of the attack through.',
      inlow: 'Input low cut: removes lows before the reverb, so bass does not muddy the tail.',
      inhigh: 'Input high cut: removes highs before the reverb for a darker sound.',
      vlow: 'Reverb low cut inside the plate: higher values make the tail thinner as it decays.',
      vhigh: 'Reverb high cut (damping) inside the plate: lower values make the tail darker as it decays, like a soft room.',
      mspeed: 'Speed of the modulation inside the plate, which keeps the tail moving and avoids a metallic ring.',
      mdepth: 'Depth of the modulation: more gives a chorus-like, shimmering tail.',
      mshape: 'Shape of the modulation: a falling ramp at the left, a triangle in the middle, a rising ramp at the right.',
      freeze: 'Holds what is in the reverb indefinitely and lets nothing new in. Play over a frozen chord as a pad.',
      diffin: 'Runs the input through the diffusers (on), or sends it straight into the plate (off) for a grainier start.',
    },
    inputs: {
      l: 'Left input. If R is empty, this signal feeds both sides.',
      r: 'Right input. If L is empty, this signal feeds both sides.',
      size: 'Control voltage added to Size: 10 V spans the whole range.',
      decay: 'Control voltage added to Decay: 10 V spans the whole range.',
      freeze: 'Freezes the reverb while the voltage is at 1 V or more, for example from KEYS Gate or an LFO Sqr.',
    },
    outputs: {
      l: 'Left output: dry plus reverb.',
      r: 'Right output: dry plus reverb.',
    },
    usage: [
      'Patch VCA Out into L, then PLATE L and R into AUDIO L and R.',
      'Turn Wet up and play: start with Size and Decay near the middle.',
      'For a pad from any sound, play a chord, press Freeze, then play over it.',
    ],
    tips: [
      'Lower Verb HC for a warm, dark tail; raise In LC to keep bass out of the reverb.',
      'Patch an LFO into Size for pitch-bending, otherworldly tails.',
      'Clear cuts the tail off at once, handy after a frozen wash.',
    ],
  },
  audio: PlateAudio,
  Panel: PlatePanel,
};

export default plate;
