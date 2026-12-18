// ATTEN: dual attenuverter. Each channel scales its input by −1…+1 and adds an offset of up to ±10 V.
import { useRef } from 'react';
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { bip, param, port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { useAudio } from '../ui/context';
import { Grow, Ins, J, K, Outs, PortRow } from '../ui/controls';
import { useRaf } from '../ui/hooks';
import { moduleColor } from '../core/moduleGroups';

const CHANNELS = [1, 2] as const;
/** Output limit in volts, like the power rails of the hardware. */
const LIMIT = 10;
/** Input span of the clipping curve, in volts: inputs beyond ±SPAN are treated as ±SPAN. */
const SPAN = 40;

/** Dual attenuverter audio. Public so the panel's lights can read the outputs. */
export class AttenAudio extends AudioModule {
  private readonly gains: GainNode[] = [];
  private readonly offsets: ConstantSourceNode[] = [];
  private readonly meters: AnalyserNode[] = [];
  private readonly normal: GainNode;
  private readonly probe = new Float32Array(1);

  /** Builds both channels: input × Atten + Offset, clipped to ±10 V. In 1 also feeds channel 2 while In 2 is empty. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    const clip = new Float32Array(1025).map((_, i) => Math.max(-LIMIT, Math.min(LIMIT, (i / 512 - 1) * SPAN)) / SPAN);
    const ins = CHANNELS.map(c => this.input('in' + c));
    this.normal = this.gain(1);
    ins[0].connect(this.normal);
    CHANNELS.forEach((c, i) => {
      const g = this.gain(this.params['att' + c]);
      ins[i].connect(g);
      if (c === 2) this.normal.connect(g);
      const off = this.constant(this.params['off' + c]);
      const pre = this.gain(1 / SPAN);
      g.connect(pre); off.connect(pre);
      const shaper = this.own(new WaveShaperNode(this.ctx, { curve: clip, oversample: 'none' }));
      const post = this.output('out' + c, this.gain(SPAN));
      pre.connect(shaper).connect(post);
      this.gains[i] = g; this.offsets[i] = off;
      this.meters[i] = this.analyser(post, 32);
    });
  }

  /** The latest output voltage of channel c (1 or 2). */
  level(c: 1 | 2) {
    this.meters[c - 1].getFloatTimeDomainData(this.probe);
    return this.probe[0] || 0;
  }

  protected onParam(k: string, v: number) {
    const i = Number(k.slice(-1)) - 1;
    if (k.startsWith('att')) this.smooth(this.gains[i].gain, v);
    else if (k.startsWith('off')) this.smooth(this.offsets[i].offset, v);
  }

  protected onPatched(port: string, on: boolean) {
    // A cable in In 2 takes over channel 2 from the copy of In 1
    if (port === 'in2') this.smooth(this.normal.gain, on ? 0 : 1);
  }
}

/** A bicolour light: red for a positive voltage, green for a negative one, brighter towards ±10 V. */
function PolarityLed({ ch }: { ch: 1 | 2 }) {
  const audio = useAudio<AttenAudio>();
  const ref = useRef<HTMLSpanElement>(null);
  useRaf(() => {
    const el = ref.current, v = audio()?.level(ch) ?? 0;
    if (!el) return;
    const c = v >= 0 ? '#ff4a3d' : '#5dff6a', x = Math.min(1, Math.abs(v) / LIMIT);
    el.style.background = c;
    el.style.boxShadow = `0 0 ${2 + 10 * x}px ${c}`;
    el.style.opacity = String(0.12 + 0.88 * Math.sqrt(x));
  });
  return <span className="led" ref={ref} title={`Channel ${ch} output polarity`} />;
}

function AttenPanel() {
  return <>
    {CHANNELS.map(c => (
      <div key={c} className="atch">
        <K p={'att' + c} /><div className="atoff"><PolarityLed ch={c} /><K p={'off' + c} size="sm" /></div>
      </div>
    ))}
    <Grow />
    <PortRow><Ins cols={1}><J p="in1" /><J p="in2" /></Ins><Outs cols={1}><J p="out1" out /><J p="out2" out /></Outs></PortRow>
  </>;
}

const atten: ModuleSpec = {
  def: {
    type: 'atten', name: 'ATTEN', full: 'Dual attenuverter', hp: 7, color: moduleColor('atten'),
    params: CHANNELS.flatMap(c => [
      param('att' + c, `Atten ${c}`, -1, 1, 1, { fmt: bip }),
      param('off' + c, `Offset ${c}`, -10, 10, 0, { fmt: v => (v > 0.005 ? '+' : '') + v.toFixed(2) + ' V' }),
    ]),
    inputs: [port('in1', 'In 1', 'cv'), port('in2', 'In 2', 'cv')],
    outputs: [port('out1', 'Out 1', 'cv'), port('out2', 'Out 2', 'cv')],
  },
  doc: {
    purpose: 'Scales, inverts and offsets voltages, to set how much a modulation does.',
    about: 'A dual attenuverter for control voltages and audio, after a classic Eurorack utility. Each channel attenuates, inverts and offsets its input: the output is the input times Atten, plus Offset, limited to ±10 V. In 1 also feeds channel 2 while In 2 is empty, so one signal can be split into two differently scaled copies. With no input, a channel is a manual DC voltage source. The lights show each output: red when positive, green when negative.',
    params: {
      att1: 'Channel 1 attenuverter: scales the input from −100% (inverted) through 0 (silent) to +100% (unchanged).',
      off1: 'Channel 1 offset: adds −10 to +10 V to the output. With nothing in In 1, it is a manual voltage source.',
      att2: 'Channel 2 attenuverter: scales the input from −100% (inverted) through 0 (silent) to +100% (unchanged).',
      off2: 'Channel 2 offset: adds −10 to +10 V to the output. With nothing in either input, it is a manual voltage source.',
    },
    inputs: {
      in1: 'Channel 1 input, any signal. It also feeds channel 2 while In 2 is empty.',
      in2: 'Channel 2 input. Patching it replaces the copy of In 1 on channel 2.',
    },
    outputs: {
      out1: 'Channel 1 output: In 1 × Atten 1 + Offset 1, within ±10 V.',
      out2: 'Channel 2 output: In 2 (or In 1) × Atten 2 + Offset 2, within ±10 V.',
    },
    usage: [
      'Patch an LFO into In 1 and Out 1 into a CV input, then set how far (Atten) and around which voltage (Offset) it moves.',
      'Turn Atten below the middle to invert the signal, for example to make a filter close as a VCA opens.',
      'Leave In 2 empty and use both outputs to send one LFO, scaled two ways, to two places.',
    ],
    tips: [
      'Turn Atten 1 right and Atten 2 left with only In 1 patched: the two outputs move in opposite directions, handy for stereo effects.',
      'With nothing patched, each channel is a steady voltage set by Offset, for example to transpose a VCO.',
    ],
  },
  audio: AttenAudio,
  Panel: AttenPanel,
};

export default atten;
