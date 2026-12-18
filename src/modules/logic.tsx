// LOGIC: AND, OR and XOR of two gates, and a comparator that turns a voltage above a threshold into a gate.
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { param, port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { useAudio } from '../ui/context';
import { Grow, Ins, J, K, LabeledLed, Outs, PortRow } from '../ui/controls';
import { moduleColor } from '../core/moduleGroups';

/** The logic outputs and the rule for each. */
const GATES: [string, (a: boolean, b: boolean) => boolean][] = [
  ['and', (a, b) => a && b], ['or', (a, b) => a || b], ['xor', (a, b) => a !== b],
];
/** Input range of the comparator's step curve, in volts either side of the threshold. */
const RANGE = 20;

/** Logic audio: event gates for AND, OR and XOR, and Web Audio step curves for the comparator. */
export class LogicAudio extends AudioModule {
  private a = false;
  private b = false;
  private readonly out: Record<string, boolean> = { and: false, or: false, xor: false };
  private readonly threshold: ConstantSourceNode;
  private readonly meter: AnalyserNode;
  private readonly probe = new Float32Array(1);

  /** Creates the jacks. The comparator adds −Threshold to its input and passes the sum through a step. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    GATES.forEach(([p]) => this.gateOutput(p));
    this.gateInput('a', (on, t) => this.set('a', on, t));
    this.gateInput('b', (on, t) => this.set('b', on, t));
    const sum = this.gain(1 / RANGE);
    this.input('in').connect(sum);
    this.threshold = this.constant(0);
    this.threshold.connect(sum);
    const step = (above: boolean) => {
      const curve = new Float32Array(4097);
      for (let i = 0; i < curve.length; i++) curve[i] = (i > 2048) === above ? 10 : 0;
      const ws = this.own(new WaveShaperNode(this.ctx, { curve }));
      sum.connect(ws);
      return ws;
    };
    this.meter = this.analyser(this.output('gt', step(true)), 32);
    this.output('lt', step(false));
  }

  protected onParam(k: string, v: number) {
    if (k === 'th') this.threshold.offset.setValueAtTime(-v, this.ctx.currentTime);
  }

  /** Whether an input (a, b) or output (and, or, xor, gt) is high now, for the lights. */
  isHigh(p: string) {
    if (p === 'a') return this.a;
    if (p === 'b') return this.b;
    if (p === 'gt') { this.meter.getFloatTimeDomainData(this.probe); return (this.probe[0] || 0) > 5; }
    return this.out[p];
  }

  /** An input changed at time t: updates every output whose result changed, at that time. */
  private set(input: 'a' | 'b', on: boolean, t: number) {
    if (this[input] === on) return;
    this[input] = on;
    t = Math.max(t, this.ctx.currentTime);
    for (const [p, f] of GATES) {
      const v = f(this.a, this.b);
      if (v === this.out[p]) continue;
      this.out[p] = v;
      this.sendGate(p, v, t);
    }
  }
}

function LogicPanel() {
  const audio = useAudio<LogicAudio>();
  const led = (p: string, label: string) => <LabeledLed label={label} get={() => (audio()?.isHigh(p) ? 1 : 0)} />;
  return <>
    <div className="logicleds">{led('a', 'A')}{led('b', 'B')}{led('and', 'And')}{led('or', 'Or')}{led('xor', 'Xor')}</div>
    <Ins><J p="a" /><J p="b" /></Ins>
    <Outs cols={3}><J p="and" out /><J p="or" out /><J p="xor" out /></Outs>
    <div className="logicsep" />
    <div className="logiccmp"><K p="th" size="sm" />{led('gt', 'In > Th')}</div>
    <Grow />
    <PortRow><Ins cols={1}><J p="in" /></Ins><Outs cols={2}><J p="gt" out /><J p="lt" out /></Outs></PortRow>
  </>;
}

const logic: ModuleSpec = {
  def: {
    type: 'logic', name: 'LOGIC', full: 'Logic and comparator', hp: 9, color: moduleColor('logic'),
    params: [param('th', 'Threshold', -10, 10, 2.5, { fmt: v => (v > 0.005 ? '+' : '') + v.toFixed(2) + ' V' })],
    inputs: [port('a', 'A', 'gate'), port('b', 'B', 'gate'), port('in', 'In', 'cv')],
    outputs: [port('and', 'And', 'gate'), port('or', 'Or', 'gate'), port('xor', 'Xor', 'gate'), port('gt', '>', 'gate'), port('lt', '<', 'gate')],
  },
  doc: {
    purpose: 'Combines gates with AND, OR and XOR, and turns voltages into gates.',
    about: 'Gate logic and a comparator, for building rhythms out of other rhythms. The top half combines two gates: And is high only while both A and B are high, Or while either is, and Xor while exactly one is. Combine two clock divisions and you get a new pattern. The bottom half is a comparator: it watches any voltage, such as an LFO or a random voltage, and outputs a gate while it is above Threshold, turning slow movement into triggers.',
    params: {
      th: 'Comparator threshold: the voltage In must be above for > to be high. Higher means shorter, rarer gates from a wave.',
    },
    inputs: {
      a: 'Logic input A: any gate or trigger, or a voltage (high from 1 V).',
      b: 'Logic input B.',
      in: 'Comparator input: any voltage, such as an LFO, an envelope or S&H.',
    },
    outputs: {
      and: 'High while both A and B are high. A clock And a slow gate lets the clock through only while the gate is open.',
      or: 'High while A or B (or both) is high: two trigger patterns merged into one.',
      xor: 'High while exactly one of A and B is high. Two clocks Xor-ed make a syncopated pattern.',
      gt: 'Comparator: 10 V while In is above Threshold, otherwise 0 V.',
      lt: 'Comparator, inverted: 10 V while In is below Threshold.',
    },
    usage: [
      'New rhythms: patch CLOCK ×2 into A and ÷3 into B, then try And, Or and Xor on a drum trigger.',
      'Gated clock: patch a fast clock into A and a slow LFO square into B. And plays bursts of notes.',
      'Triggers from a wave: patch a slow LFO into In and > into an ADSR Gate. Threshold sets how long each note lasts.',
    ],
    tips: [
      'Add two LFOs at odd rates in a MIX and send them to the comparator: the gates come at irregular, never-repeating times.',
      'Patch the comparator output into A to combine it with a clock: notes only play on the beat, but only when the wave is high.',
    ],
  },
  audio: LogicAudio,
  Panel: LogicPanel,
};

export default logic;
