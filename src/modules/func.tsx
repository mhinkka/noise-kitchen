// FUNC: dual function generator after Make Noise Maths. Each channel rises and falls when triggered
// (an envelope), cycles on its own (an LFO) or follows a voltage slowly (a slew limiter).
import { AudioHost } from '../audio/AudioModule';
import { DspModule } from '../audio/DspModule';
import { FuncDsp } from '../audio/funcDsp';
import { bip, param, port, sec, toggle } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { useAudio } from '../ui/context';
import { Grow, Ins, J, K, Led, Outs, PortRow, T } from '../ui/controls';
import { moduleColor } from '../core/moduleGroups';

const CHANNELS = [1, 2] as const;
const SETTINGS = CHANNELS.flatMap(c => ['rise' + c, 'fall' + c, 'curve' + c, 'cycle' + c]);
/** Input jacks, in the processor's channel order. */
const INPUTS = CHANNELS.flatMap(c => ['in' + c, 'trig' + c, 'time' + c]);
/** Output jacks, in the processor's channel order. */
const OUTPUTS = ['out1', 'out2', 'eoc1', 'eoc2'];

/** Function generator audio. Public so the panel's lights can read the outputs. */
export class FuncAudio extends DspModule {
  private readonly meters: AnalyserNode[] = [];
  private readonly probe = new Float32Array(1);

  /** Builds the jacks around the processor. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params, FuncDsp, 'func-maths', INPUTS.length, SETTINGS, OUTPUTS.length);
    INPUTS.forEach((p, i) => this.input(p).connect(this.dspIn, 0, i));
    OUTPUTS.forEach((p, i) => {
      const o = this.output(p, this.gain(1));
      this.dspOut.connect(o, i);
      if (i < 2) this.meters[i] = this.analyser(o, 32);
    });
  }

  /** Channel c's output now, 0–1 of its 10 V range. */
  level(c: 1 | 2) {
    this.meters[c - 1].getFloatTimeDomainData(this.probe);
    return (this.probe[0] || 0) / 10;
  }

  protected onPatched(port: string, on: boolean) {
    if (port === 'in1' || port === 'in2') this.setDsp({ [port + 'On']: on ? 1 : 0 });
  }

  protected onDspReady() { this.setDsp({ in1On: this.isPatched('in1') ? 1 : 0, in2On: this.isPatched('in2') ? 1 : 0 }); }
}

function FuncPanel() {
  const audio = useAudio<FuncAudio>();
  return <>
    {CHANNELS.map(c => (
      <div key={c} className="funcch">
        <span className="utiln">{c}</span>
        <K p={'rise' + c} size="sm" /><K p={'fall' + c} size="sm" /><K p={'curve' + c} size="sm" />
        <Led color="#ff9a3d" get={() => audio()?.level(c) ?? 0} />
        <T p={'cycle' + c} />
      </div>
    ))}
    <Grow />
    {CHANNELS.map(c => (
      <PortRow key={c}>
        <Ins cols={3}><J p={'in' + c} /><J p={'trig' + c} /><J p={'time' + c} /></Ins>
        <Outs cols={2}><J p={'out' + c} out /><J p={'eoc' + c} out /></Outs>
      </PortRow>
    ))}
  </>;
}

const DEFAULTS: Record<1 | 2, [number, number]> = { 1: [0.01, 0.4], 2: [0.5, 0.5] };

const func: ModuleSpec = {
  def: {
    type: 'func', name: 'FUNC', full: 'Function generator', hp: 13, color: moduleColor('func'),
    params: CHANNELS.flatMap(c => [
      param('rise' + c, `Rise ${c}`, 0.001, 20, DEFAULTS[c][0], { exp: true, fmt: sec }),
      param('fall' + c, `Fall ${c}`, 0.001, 20, DEFAULTS[c][1], { exp: true, fmt: sec }),
      param('curve' + c, `Curve ${c}`, -1, 1, 0, { fmt: v => (Math.abs(v) < 0.02 ? 'Lin' : v < 0 ? 'Log ' : 'Exp ') + bip(v).replace(/^[+-]/, '') }),
      toggle('cycle' + c, `Cycle ${c}`),
    ]),
    inputs: CHANNELS.flatMap(c => [port('in' + c, 'In ' + c, 'cv'), port('trig' + c, 'Trig ' + c, 'gate'), port('time' + c, 'Time ' + c, 'cv')]),
    outputs: [port('out1', 'Out 1', 'cv'), port('out2', 'Out 2', 'cv'), port('eoc1', 'EOC 1', 'gate'), port('eoc2', 'EOC 2', 'gate')],
  },
  doc: {
    purpose: 'A shape generator: envelopes, slopes and slow cycles.',
    about: 'A dual function generator in the style of Make Noise Maths, one of the most used modules for learning modular synthesis. Each channel makes one shape: it rises to 10 V in the Rise time and falls back in the Fall time. What that shape becomes depends on how you patch it. Trigger it and it is an envelope. Switch Cycle on and it retriggers itself, so it is an LFO whose speed and shape come from Rise and Fall. Patch a voltage into In and it follows it slowly, so it is a slew limiter. EOC (end of cycle) goes high when a fall ends, so one channel can trigger the other, or itself.',
    params: {
      rise1: 'Channel 1 rise time: how long it takes to go from 0 to 10 V. As an envelope this is the attack.',
      fall1: 'Channel 1 fall time: how long it takes to come back down. As an envelope this is the decay.',
      curve1: 'Channel 1 shape. Log (left) rises fast then slows, like a plucked string fading in. Lin (centre) is a straight ramp. Exp (right) starts slowly and speeds up on the way up, and falls fast then slowly: the natural shape of a decaying sound.',
      cycle1: 'Channel 1 cycle: retrigger at the end of every fall, so the channel runs on its own as an LFO.',
      rise2: 'Channel 2 rise time.',
      fall2: 'Channel 2 fall time.',
      curve2: 'Channel 2 shape: Log, Lin or Exp.',
      cycle2: 'Channel 2 cycle: run as an LFO.',
    },
    inputs: {
      in1: 'Channel 1 signal input. The output follows this voltage, no faster than Rise going up and Fall going down. A triggered cycle then falls back to this voltage instead of 0 V.',
      trig1: 'Channel 1 trigger. A rising edge starts a full rise and fall. Ignored while rising, so it will not stutter on fast triggers.',
      time1: 'Channel 1 time CV: makes both Rise and Fall faster by one octave per volt, slower for negative voltages.',
      in2: 'Channel 2 signal input, followed slowly.',
      trig2: 'Channel 2 trigger: starts a rise and fall.',
      time2: 'Channel 2 time CV, one octave per volt.',
    },
    outputs: {
      out1: 'Channel 1 shape, 0–10 V, the same range as ADSR. Patch it into a VCA CV, a filter cutoff or a VCO FM input.',
      out2: 'Channel 2 shape, 0–10 V.',
      eoc1: 'Channel 1 end of cycle: 10 V from the end of a fall until the next rise. While cycling, a short trigger at the end of each fall.',
      eoc2: 'Channel 2 end of cycle.',
    },
    usage: [
      'Envelope: patch a gate or trigger (KEYS Gate, SEQ-8 Gate, a CLOCK output) into Trig and Out into a VCA CV. Rise is the attack and Fall the decay.',
      'LFO: switch Cycle on. Equal Rise and Fall make a triangle; a short Rise and long Fall make a falling ramp, and the other way round a rising one.',
      'Slew: patch KEYS V/Oct into In and Out into VCO V/Oct for portamento.',
      'Chain: patch EOC 1 into Trig 2. When channel 1 finishes, channel 2 starts, so you get two envelopes one after the other.',
    ],
    tips: [
      'Patch EOC of a channel into its own Trig with Cycle off: it now cycles too, and you can interrupt it by unplugging the cable.',
      'Send a slow LFO into Time to make a cycling channel speed up and slow down.',
      'At very short Rise and Fall times a cycling channel becomes an oscillator you can hear.',
    ],
  },
  audio: FuncAudio,
  Panel: FuncPanel,
};

export default func;
