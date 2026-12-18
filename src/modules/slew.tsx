// SLEW: dual slew limiter with separate rise and fall times, for portamento, smoothing and lag envelopes.
import { AudioHost } from '../audio/AudioModule';
import { DspModule } from '../audio/DspModule';
import { SlewDsp } from '../audio/slewDsp';
import { param, port, sec, toggle } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { Grow, Ins, J, K, Outs, PortRow, T } from '../ui/controls';
import { moduleColor } from '../core/moduleGroups';

const CHANNELS = [1, 2] as const;
const SETTINGS = CHANNELS.flatMap(c => ['rise' + c, 'fall' + c, 'shape' + c]);

/** Slew limiter audio: a processor with two input and two output channels. */
class SlewAudio extends DspModule {
  /** Builds the jacks around the processor. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, SlewDsp, 'slew-limiter', 2, SETTINGS);
    CHANNELS.forEach((c, i) => {
      this.input('in' + c).connect(this.dspIn, 0, i);
      this.dspOut.connect(this.output('out' + c, this.gain(1)), i);
    });
  }

  protected onPatched(port: string, on: boolean) {
    if (port === 'in2') this.setDsp({ in2On: on ? 1 : 0 });
  }

  protected onDspReady() { this.setDsp({ in2On: this.isPatched('in2') ? 1 : 0 }); }
}

function SlewPanel() {
  return <>
    {CHANNELS.map(c => (
      <div key={c} className="slewch">
        <span className="utiln">{c}</span>
        <K p={'rise' + c} size="sm" /><K p={'fall' + c} size="sm" />
        <T p={'shape' + c} labels={['Lin', 'Exp']} />
      </div>
    ))}
    <Grow />
    {CHANNELS.map(c => <PortRow key={c}><Ins cols={1}><J p={'in' + c} /></Ins><Outs cols={1}><J p={'out' + c} out /></Outs></PortRow>)}
  </>;
}

const slew: ModuleSpec = {
  def: {
    type: 'slew', name: 'SLEW', full: 'Slew limiter', hp: 9, color: moduleColor('slew'), poly: true,
    params: CHANNELS.flatMap(c => [
      param('rise' + c, `Rise ${c}`, 0.001, 10, 0.1, { exp: true, fmt: sec }),
      param('fall' + c, `Fall ${c}`, 0.001, 10, 0.1, { exp: true, fmt: sec }),
      toggle('shape' + c, `Shape ${c}`),
    ]),
    inputs: CHANNELS.map(c => port('in' + c, 'In ' + c, 'cv')),
    outputs: CHANNELS.map(c => port('out' + c, 'Out ' + c, 'cv')),
  },
  doc: {
    purpose: 'Smooths jumps in a voltage: glides between notes, softer changes.',
    about: 'A dual slew limiter, also called a lag processor. Its output follows its input, but no faster than the Rise time going up and the Fall time going down, so jumps become glides. On a pitch voltage that is portamento; on stepped or random voltages it smooths them; on a gate it makes a simple attack and release envelope. In 2 is normalled to In 1, so one signal can be slewed two ways.',
    params: {
      rise1: 'Channel 1 rise time: how slowly the output may go up. Linear: the time a 10 V jump takes. Exponential: the time any jump takes to settle.',
      fall1: 'Channel 1 fall time: how slowly the output may go down.',
      shape1: 'Channel 1 shape. Lin glides at a constant speed, so small jumps are quick and large ones slow. Exp curves in like a capacitor charging and takes the same time for any jump, the usual sound of portamento.',
      rise2: 'Channel 2 rise time: how slowly the output may go up.',
      fall2: 'Channel 2 fall time: how slowly the output may go down.',
      shape2: 'Channel 2 shape: Lin (constant speed) or Exp (constant time).',
    },
    inputs: {
      in1: 'Channel 1 input, any voltage: a pitch, a CV, a gate or even audio.',
      in2: 'Channel 2 input. Normalled to In 1 while empty.',
    },
    outputs: {
      out1: 'Channel 1 input, slewed.',
      out2: 'Channel 2 input (or In 1), slewed.',
    },
    usage: [
      'Portamento: patch KEYS V/Oct into In 1 and Out 1 into VCO V/Oct, then set Rise and Fall to about 0.1 s.',
      'Lag envelope: patch a gate into In 1 and Out 1 into a VCA CV. Rise is the attack and Fall the release.',
      'Smooth random: patch S&H Out into In 1 and Out 1 into a filter cutoff for random, gliding movement.',
    ],
    tips: [
      'Set Rise short and Fall long to glide only when a melody goes down.',
      'With very short times it softens the clicks of a square wave, or rounds an LFO square into a smoother shape.',
    ],
  },
  audio: SlewAudio,
  Panel: SlewPanel,
};

export default slew;
