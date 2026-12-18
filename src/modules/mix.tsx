// MIX: four-channel mixer.
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { param, port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { Grow, J, K, Outs } from '../ui/controls';
import { moduleColor } from '../core/moduleGroups';

const CHANNELS = [1, 2, 3, 4];

class MixAudio extends AudioModule {
  private readonly channels: GainNode[];
  private readonly master: GainNode;

  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.master = this.output('out', this.gain(0.8));
    this.channels = CHANNELS.map(i => {
      const g = this.gain(0.8);
      this.input('i' + i).connect(g).connect(this.master);
      return g;
    });
  }

  protected onParam(k: string, v: number) {
    const g = k === 'master' ? this.master : this.channels[+k.slice(1) - 1];
    this.smooth(g.gain, v);
  }
}

function MixPanel() {
  return <>
    <div className="mixrows">{CHANNELS.map(i => <div key={i}><J p={'i' + i} /><K p={'l' + i} size="sm" /></div>)}</div>
    <Grow />
    <div className="mixrows"><div><K p="master" size="sm" /><Outs cols={1}><J p="out" out /></Outs></div></div>
  </>;
}

const mix: ModuleSpec = {
  def: {
    type: 'mix', name: 'MIX', full: 'Mixer', hp: 10, color: moduleColor('mix'),
    params: [...CHANNELS.map(i => param('l' + i, 'Ch ' + i, 0, 1, 0.8)), param('master', 'Master', 0, 1, 0.8)],
    inputs: CHANNELS.map(i => port('i' + i, 'In ' + i)),
    outputs: [port('out', 'Out')],
  },
  doc: {
    purpose: 'Adds up to four signals into one, each with its own level.',
    about: 'A four-channel mixer. It adds up to four signals into one, each with its own level, so several oscillators or sound sources can share one filter and amplifier.',
    params: {
      ...Object.fromEntries(CHANNELS.map(i => ['l' + i, `Level of input ${i}.`])),
      master: 'Level of the summed output.',
    },
    inputs: Object.fromEntries(CHANNELS.map(i => ['i' + i, `Signal input ${i}.`])),
    outputs: { out: 'The sum of all four channels, scaled by Master.' },
    usage: [
      'Patch two or more sources into the inputs, set their balance with the channel knobs, and patch Out into a VCF or VCA.',
      'The Drawbar organ preset uses it to blend sines an octave and a twelfth apart.',
    ],
    tips: ['Lower Master if the result distorts: the audio output’s limiter will squash loud mixes.'],
  },
  audio: MixAudio,
  Panel: MixPanel,
};

export default mix;
