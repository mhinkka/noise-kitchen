// S&H: dual sample and hold with built-in noise, and a track-and-hold mode.
import { useRef } from 'react';
import { AudioHost } from '../audio/AudioModule';
import { DspModule } from '../audio/DspModule';
import { ShDsp } from '../audio/shDsp';
import { port, toggle } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { useAudio } from '../ui/context';
import { Grow, Ins, J, Outs, PortRow, T } from '../ui/controls';
import { useRaf } from '../ui/hooks';
import { moduleColor } from '../core/moduleGroups';

const CHANNELS = [1, 2] as const;
const SETTINGS = ['th1', 'th2'];
/** Input jacks, in the processor's channel order. */
const INPUTS = ['in1', 'trig1', 'in2', 'trig2'];
/** Patched jacks the processor needs to know about, and the setting each one sets. */
const FLAGS: Record<string, string> = { in1: 'in1On', in2: 'in2On', trig2: 'trig2On' };

/** Sample and hold audio. Public so the panel's lights can read the held voltages. */
export class ShAudio extends DspModule {
  private readonly meters: AnalyserNode[] = [];
  private readonly probe = new Float32Array(1);

  /** Builds the jacks around the processor. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, ShDsp, 'sh-sample-hold', INPUTS.length, SETTINGS);
    INPUTS.forEach((p, i) => this.input(p).connect(this.dspIn, 0, i));
    CHANNELS.forEach((c, i) => {
      const o = this.output('out' + c, this.gain(1));
      this.dspOut.connect(o, i);
      this.meters[i] = this.analyser(o, 32);
    });
  }

  /** The voltage channel c holds now. */
  level(c: 1 | 2) {
    this.meters[c - 1].getFloatTimeDomainData(this.probe);
    return this.probe[0] || 0;
  }

  protected onPatched(port: string, on: boolean) {
    const f = FLAGS[port];
    if (f) this.setDsp({ [f]: on ? 1 : 0 });
  }

  protected onDspReady() {
    this.setDsp(Object.fromEntries(Object.entries(FLAGS).map(([p, f]) => [f, this.isPatched(p) ? 1 : 0])));
  }
}

/** A light showing the held voltage: red when positive, green when negative, brighter towards ±5 V. */
function HeldLed({ ch }: { ch: 1 | 2 }) {
  const audio = useAudio<ShAudio>();
  const ref = useRef<HTMLSpanElement>(null);
  useRaf(() => {
    const el = ref.current, v = audio()?.level(ch) ?? 0;
    if (!el) return;
    const c = v >= 0 ? '#ff4a3d' : '#5dff6a', x = Math.min(1, Math.abs(v) / 5);
    el.style.background = c;
    el.style.boxShadow = `0 0 ${2 + 10 * x}px ${c}`;
    el.style.opacity = String(0.12 + 0.88 * Math.sqrt(x));
  });
  return <span className="led" ref={ref} title={`Channel ${ch} held voltage`} />;
}

function ShPanel() {
  return <>
    {CHANNELS.map(c => (
      <div key={c} className="utilch">
        <span className="utiln">{c}</span>
        <HeldLed ch={c} />
        <T p={'th' + c} labels={['Track', 'Track']} />
      </div>
    ))}
    <Grow />
    {CHANNELS.map(c => (
      <PortRow key={c}><Ins><J p={'in' + c} /><J p={'trig' + c} /></Ins><Outs cols={1}><J p={'out' + c} out /></Outs></PortRow>
    ))}
  </>;
}

const sh: ModuleSpec = {
  def: {
    type: 'sh', name: 'S&H', full: 'Sample and hold', hp: 9, color: moduleColor('sh'),
    params: CHANNELS.map(c => toggle('th' + c, `Track ${c}`)),
    inputs: CHANNELS.flatMap(c => [port('in' + c, 'In ' + c, 'cv'), port('trig' + c, 'Trig ' + c, 'gate')]),
    outputs: CHANNELS.map(c => port('out' + c, 'Out ' + c, 'cv')),
  },
  doc: {
    purpose: 'Samples a voltage at each gate: stepped random notes and changes.',
    about: 'A dual sample and hold, the classic source of random voltages. Every trigger takes a snapshot of the voltage at In and holds it at Out until the next trigger, turning a moving signal into steps. With nothing in In 1, it samples built-in white noise, so each trigger gives a new random voltage between −5 and +5 V. In 2 is normalled to In 1 and Trig 2 to Trig 1, so one cable can drive both channels. The lights show the held voltages: red when positive, green when negative.',
    params: {
      th1: 'Channel 1 track and hold: instead of sampling at the edge, Out follows In for as long as the trigger is high, and holds when it falls.',
      th2: 'Channel 2 track and hold: Out follows In while Trig 2 is high, and holds when it falls.',
    },
    inputs: {
      in1: 'The voltage channel 1 samples. Normalled to built-in white noise (±5 V) while empty.',
      trig1: 'Each rise above 1 V takes a new sample on channel 1. Also drives channel 2 while Trig 2 is empty.',
      in2: 'The voltage channel 2 samples. Normalled to In 1 (or the noise) while empty.',
      trig2: 'Each rise above 1 V takes a new sample on channel 2. Normalled to Trig 1.',
    },
    outputs: {
      out1: 'The voltage held by channel 1.',
      out2: 'The voltage held by channel 2.',
    },
    usage: [
      'Patch an LFO Sqr into Trig 1 and Out 1 into QUANT and on to a VCO: every beat plays a new random note in key.',
      'Patch Out 1 into a resonant VCF cutoff for the classic random “computer” filter steps.',
      'Patch a slow LFO into In 1: the triggers turn its smooth curve into a staircase.',
    ],
    tips: [
      'Patch Trig 2 from a different, slower clock: channel 2 then changes less often than channel 1 while sampling the same noise.',
      'Put SLEW after Out for random voltages that glide instead of jumping.',
      'Track mode with a gate from KEYS remembers the last note’s voltage after you let go.',
    ],
  },
  audio: ShAudio,
  Panel: ShPanel,
};

export default sh;
