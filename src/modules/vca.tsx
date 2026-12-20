// VCA: voltage-controlled amplifier.
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { param, port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { Grow, Ins, J, K, Knobs, Outs } from '../ui/controls';
import { moduleColor } from '../core/moduleGroups';

class VcaAudio extends AudioModule {
  private readonly amp: GainNode;
  private readonly cv: GainNode;

  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.amp = this.gain(0);
    this.input('in').connect(this.amp);
    this.cv = this.gain(0.1);
    this.input('cv').connect(this.cv);
    this.cv.connect(this.amp.gain);
    this.output('out', this.amp);
  }

  protected onParam() { this.updateGain(); }
  protected onPatched() { this.updateGain(); }

  /** With CV patched the gain is fully CV-controlled (10 V = unity × level); otherwise the knob sets it. */
  private updateGain() {
    const L = this.params.level;
    this.smooth(this.amp.gain, this.isPatched('cv') ? 0 : L);
    this.smooth(this.cv.gain, L / 10);
  }
}

function VcaPanel() {
  return <>
    <Knobs cols={1}><K p="level" /></Knobs>
    <Grow />
    <Ins cols={1}><J p="in" /><J p="cv" /></Ins>
    <Outs cols={1}><J p="out" out /></Outs>
  </>;
}

const vca: ModuleSpec = {
  def: {
    type: 'vca', name: 'VCA', full: 'Amplifier', hp: 6, color: moduleColor('vca'), poly: true, rests: true, openedBy: 'cv',
    params: [param('level', 'Level', 0, 2, 1)],
    inputs: [port('in', 'In'), port('cv', 'CV', 'cv')],
    outputs: [port('out', 'Out')],
  },
  doc: {
    purpose: 'Controls volume with a voltage, so notes can start and stop.',
    about: 'A voltage-controlled amplifier: a volume control that a voltage can turn. With nothing in CV it simply passes the signal at the Level setting. With a CV patched, the sound is silent until the control voltage opens it. Level goes up to 200%, so it can also make a quiet signal louder.',
    params: {
      level: 'Overall gain, 0 to 200%. 100% passes the signal unchanged; above that it is boosted, up to twice as loud (+6 dB), which can clip at the AUDIO output. With CV patched, it scales how far the CV opens the amplifier.',
    },
    inputs: {
      in: 'The audio to control, usually the VCF LPF output.',
      cv: 'Control voltage: 0 V is silent and 10 V gives the Level setting. Patch ADSR Env here so notes start and stop.',
    },
    outputs: {
      out: 'The amplified audio. Patch it into AUDIO L, a DELAY, or a MIX.',
    },
    usage: [
      'Patch VCF LPF into In and Out into AUDIO L.',
      'Patch ADSR Env into CV. Without it, the oscillator drones continuously.',
    ],
    tips: [
      'Patch an LFO into CV instead of an envelope for tremolo.',
      'Turn Level above 100% to bring up a quiet source such as INPUT, or to drive FOLD or a filter harder.',
    ],
  },
  audio: VcaAudio,
  Panel: VcaPanel,
};

export default vca;
