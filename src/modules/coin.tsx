// COIN: dual Bernoulli gate. Each gate or trigger at In tosses a weighted coin and goes to output A or B.
import { useRef } from 'react';
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { clamp, param, port, toggle } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { useAudio } from '../ui/context';
import { Grow, Ins, J, K, Outs, PortRow, T } from '../ui/controls';
import { useRaf } from '../ui/hooks';
import { moduleColor } from '../core/moduleGroups';

const CHANNELS = [1, 2] as const;
type Side = 'a' | 'b';

/** One channel's state: the side chosen last, and which outputs are high. */
interface Channel { last: Side; high: Record<Side, boolean>; inHigh: boolean }

/** Bernoulli gate audio. Public so the panel's lights can show which output is high. */
export class CoinAudio extends AudioModule {
  private readonly ch: Record<1 | 2, Channel> = {
    1: { last: 'a', high: { a: false, b: false }, inHigh: false },
    2: { last: 'a', high: { a: false, b: false }, inHigh: false },
  };
  private readonly pIn: AnalyserNode[];
  private readonly probe = new Float32Array(1);

  /** Creates the jacks. In 1 also drives channel 2 while In 2 is empty. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.pIn = CHANNELS.map(c => this.analyser(this.input('p' + c), 32));
    CHANNELS.forEach(c => { this.gateOutput('a' + c); this.gateOutput('b' + c); });
    this.gateInput('in1', (on, t) => {
      this.gate(1, on, t);
      if (!this.isPatched('in2')) this.gate(2, on, t);
    });
    this.gateInput('in2', (on, t) => this.gate(2, on, t));
  }

  /** Whether output A or B of channel c is high now, as the panel lights show. */
  isHigh(c: 1 | 2, side: Side) { return this.ch[c].high[side]; }

  protected onPatched(port: string) {
    // Plugging or unplugging In 2 hands channel 2 between In 1 and In 2: start it from a closed gate
    if (port === 'in2' && this.ch[2].inHigh) this.gate(2, false, this.ctx.currentTime);
  }

  /** Chance (0–1) of the coin landing on B (or, in toggle mode, of switching side): the knob plus P CV, 10 V for the full range. */
  private chance(c: 1 | 2) {
    this.pIn[c - 1].getFloatTimeDomainData(this.probe);
    return clamp(this.params['prob' + c] + (this.probe[0] || 0) / 10, 0, 1);
  }

  /** A gate edge on channel c's input at time t. */
  private gate(c: 1 | 2, on: boolean, t: number) {
    const s = this.ch[c];
    if (on === s.inHigh) return;
    s.inHigh = on;
    t = Math.max(t, this.ctx.currentTime);
    const latch = this.params['lat' + c] >= 0.5;
    if (!on) {
      // Outside latch mode the chosen output follows the input gate and closes with it
      if (!latch) this.set(c, s.last, false, t);
      return;
    }
    const heads = Math.random() >= this.chance(c);
    const side: Side = this.params['tog' + c] >= 0.5
      ? (heads ? s.last : s.last === 'a' ? 'b' : 'a') // toggle: heads stays, tails switches side
      : (heads ? 'a' : 'b');
    const other: Side = side === 'a' ? 'b' : 'a';
    s.last = side;
    this.set(c, other, false, t);
    if (!latch && s.high[side]) this.set(c, side, false, t); // a brief low so a repeated side is a new gate
    this.set(c, side, true, t + (latch ? 0 : 0.001));
  }

  private set(c: 1 | 2, side: Side, on: boolean, t: number) {
    this.ch[c].high[side] = on;
    this.sendGate(side + c, on, t);
  }
}

/** The A and B lights of one channel. */
function SideLeds({ c }: { c: 1 | 2 }) {
  const audio = useAudio<CoinAudio>();
  const a = useRef<HTMLSpanElement>(null), b = useRef<HTMLSpanElement>(null);
  useRaf(() => {
    const m = audio();
    a.current?.classList.toggle('lit', !!m?.isHigh(c, 'a'));
    b.current?.classList.toggle('lit', !!m?.isHigh(c, 'b'));
  });
  return <div className="coinleds"><span className="sled ca" ref={a} title="A" /><span className="sled cb" ref={b} title="B" /></div>;
}

function CoinPanel() {
  return <>
    {CHANNELS.map(c => (
      <div key={c} className="coinch">
        <K p={'prob' + c} />
        <div className="coinside"><SideLeds c={c} /><T p={'tog' + c} labels={['Toggle', 'Toggle']} /><T p={'lat' + c} labels={['Latch', 'Latch']} /></div>
      </div>
    ))}
    <Grow />
    {CHANNELS.map(c => (
      <PortRow key={c}><Ins><J p={'in' + c} /><J p={'p' + c} /></Ins><Outs><J p={'a' + c} out /><J p={'b' + c} out /></Outs></PortRow>
    ))}
  </>;
}

const coin: ModuleSpec = {
  def: {
    type: 'coin', name: 'COIN', full: 'Bernoulli gate', hp: 10, color: moduleColor('coin'),
    params: CHANNELS.flatMap(c => [
      param('prob' + c, `Prob ${c}`, 0, 1, 0.5, { fmt: v => `A ${Math.round((1 - v) * 100)}% · B ${Math.round(v * 100)}%` }),
      toggle('tog' + c, `Toggle ${c}`),
      toggle('lat' + c, `Latch ${c}`),
    ]),
    inputs: [port('in1', 'In 1', 'gate'), port('p1', 'P 1', 'cv'), port('in2', 'In 2', 'gate'), port('p2', 'P 2', 'cv')],
    outputs: [port('a1', 'A 1', 'gate'), port('b1', 'B 1', 'gate'), port('a2', 'A 2', 'gate'), port('b2', 'B 2', 'gate')],
  },
  doc: {
    purpose: 'Sends each gate one of two ways at random, for surprising rhythms.',
    about: 'A dual Bernoulli gate, after a classic Eurorack random module: every gate or trigger arriving at In tosses a virtual coin and is sent to output A (heads) or B (tails). The Prob knob weights the coin, from always A through 50/50 to always B. Use it to make drum patterns vary, split one clock into two random rhythms, or switch between two sounds at random. In 1 also drives channel 2 while In 2 is empty.',
    params: {
      prob1: 'Channel 1 odds: fully left every gate goes to A, fully right every gate goes to B, in the middle it is 50/50. In toggle mode it is the chance of switching side.',
      tog1: 'Channel 1 toggle mode: heads keeps sending gates to the same output as last time, tails switches to the other one. With Prob fully right, gates alternate A, B, A, B.',
      lat1: 'Channel 1 latch mode: the chosen output stays high until the other output is chosen, instead of following the input gate.',
      prob2: 'Channel 2 odds: fully left every gate goes to A, fully right every gate goes to B, in the middle it is 50/50. In toggle mode it is the chance of switching side.',
      tog2: 'Channel 2 toggle mode: heads keeps sending gates to the same output as last time, tails switches to the other one. With Prob fully right, gates alternate A, B, A, B.',
      lat2: 'Channel 2 latch mode: the chosen output stays high until the other output is chosen, instead of following the input gate.',
    },
    inputs: {
      in1: 'Channel 1 gate or trigger: each rise above 1 V tosses the coin. It also drives channel 2 while In 2 is empty.',
      p1: 'Control voltage added to Prob 1: +10 V sweeps it from always A to always B.',
      in2: 'Channel 2 gate or trigger. Patching it replaces the copy of In 1 on channel 2.',
      p2: 'Control voltage added to Prob 2: +10 V sweeps it from always A to always B.',
    },
    outputs: {
      a1: 'Channel 1 heads: a 10 V gate as long as the input gate (or held, in latch mode).',
      b1: 'Channel 1 tails: a 10 V gate as long as the input gate (or held, in latch mode).',
      a2: 'Channel 2 heads, as A 1.',
      b2: 'Channel 2 tails, as B 1.',
    },
    usage: [
      'Patch a clock, such as an LFO Sqr or a SEQ gate, into In 1, and A 1 and B 1 into two drum or envelope triggers.',
      'Turn Prob to set how often B fires instead of A.',
      'Leave In 2 empty to toss a second, independent coin on the same clock with channel 2.',
    ],
    tips: [
      'Use only output A with Prob a little right of fully left, and a few of the beats drop out at random: an instant variation for a steady hi-hat.',
      'In latch mode, A and B make good random switches: patch them into two VCAs’ CV to swap between two sounds.',
      'Patch a slow LFO into P to make a pattern busier and calmer over time.',
    ],
  },
  audio: CoinAudio,
  Panel: CoinPanel,
};

export default coin;
