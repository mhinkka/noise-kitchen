// DELAY: echo with feedback and a darkening tone filter.
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { param, port, sec } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { Grow, Ins, J, K, Knobs, Outs } from '../ui/controls';
import { moduleColor } from '../core/moduleGroups';

class DelayAudio extends AudioModule {
  private readonly line: DelayNode;
  private readonly feedback: GainNode;
  private readonly wet: GainNode;
  private readonly dry: GainNode;

  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    const i = this.input('in'), o = this.output('out', this.gain(1));
    this.dry = this.gain(0.7);
    this.wet = this.gain(0.3);
    this.feedback = this.gain(0.4);
    this.line = this.own(new DelayNode(this.ctx, { maxDelayTime: 2.5, delayTime: 0.35 }));
    const tone = this.own(new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: 3800 })); // each repeat a little darker
    i.connect(this.dry).connect(o);
    i.connect(this.line);
    this.line.connect(this.wet).connect(o);
    this.line.connect(tone).connect(this.feedback).connect(this.line);
  }

  protected onParam(k: string, v: number) {
    // A slower glide gives tape-like pitch bends; a line moves it in straight slopes, as its 25 ms steps were heard as roughness
    if (k === 'time') this.follow(this.line.delayTime, v, 0.08);
    else if (k === 'fb') this.smooth(this.feedback.gain, v);
    else { this.smooth(this.wet.gain, v); this.smooth(this.dry.gain, 1 - v); }
  }
}

function DelayPanel() {
  return <>
    <Knobs cols={1}><K p="time" size="lg" /></Knobs>
    <Knobs><K p="fb" /><K p="mix" /></Knobs>
    <Grow />
    <Ins cols={1}><J p="in" /></Ins>
    <Outs cols={1}><J p="out" out /></Outs>
  </>;
}

const delay: ModuleSpec = {
  def: {
    type: 'delay', name: 'DELAY', full: 'Echo', hp: 8, color: moduleColor('delay'),
    params: [
      param('time', 'Time', 0.01, 2, 0.35, { exp: true, fmt: sec, timed: true }),
      param('fb', 'Feedback', 0, 0.95, 0.4),
      param('mix', 'Mix', 0, 1, 0.3),
    ],
    inputs: [port('in', 'In')],
    outputs: [port('out', 'Out')],
  },
  doc: {
    purpose: 'Echoes: repeats the sound after a delay.',
    about: 'An echo effect. It repeats the incoming sound after a delay, with each repeat a little quieter and darker, adding space and rhythm.',
    params: {
      time: 'Time between repeats, from 10 ms (doubling and metallic effects) to 2 s (long echoes).',
      fb: 'Feedback: how much of each echo is fed back in. Higher settings give more, longer-lasting repeats.',
      mix: 'Balance between the dry signal and the echoes. At 100%, you hear only the echoes.',
    },
    inputs: { in: 'The audio to echo, usually the VCA output.' },
    outputs: { out: 'Dry signal plus echoes. Patch it into AUDIO L.' },
    usage: [
      'Insert it between the VCA and the audio output: VCA Out to DELAY In, DELAY Out to AUDIO L.',
      'Turn Time while notes play for pitch-bending, tape-like effects.',
    ],
  },
  audio: DelayAudio,
  Panel: DelayPanel,
};

export default delay;
