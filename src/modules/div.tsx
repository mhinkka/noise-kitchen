// DIV: clock divider and multiplier. One clock in, four gate outputs, each at its own ratio of it,
// from ÷16 to ×16, with a Reset input that lines the divisions up again.
import { useRef } from 'react';
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { ClockRatio, RATIOS, ratioLabel } from '../audio/clockRatio';
import { param, port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { useAudio, usePanel } from '../ui/context';
import { Grow, Ins, J, K, Outs, PortRow } from '../ui/controls';
import { useRaf } from '../ui/hooks';
import { moduleColor } from '../core/moduleGroups';

const CHANNELS = [1, 2, 3, 4] as const;
type Channel = typeof CHANNELS[number];
/** How far ahead of the audio clock gates are handed out, in seconds: more than the time between two ticks. */
const LOOKAHEAD = 0.1;
/** Starting ratio of each output: ×2, ÷2, ÷4, ÷8. */
const DEFAULTS: Record<Channel, number> = { 1: 2, 2: 1 / 2, 3: 1 / 4, 4: 1 / 8 };

/** Divider audio: one ClockRatio per output. Public so the panel's lights can show the outputs. */
export class DivAudio extends AudioModule {
  private readonly ch = CHANNELS.map(() => new ClockRatio());
  /** When each output last went high and low, for its light. */
  private readonly lit = CHANNELS.map(() => ({ on: -1, off: -1 }));

  /** Creates the jacks. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    CHANNELS.forEach(c => this.gateOutput('o' + c));
    this.gateInput('clk', (on, t) => { if (on) { this.ch.forEach(r => r.clock(t)); this.send(this.ctx.currentTime); } });
    this.gateInput('reset', (on, t) => { if (on) { this.ch.forEach(r => r.reset(t)); this.send(this.ctx.currentTime); } });
  }

  /** Whether output c is high now, as its light shows. */
  isHigh(c: Channel) {
    const l = this.lit[c - 1], now = this.ctx.currentTime;
    return l.on >= 0 && l.on <= now && (l.off < l.on || l.off > now);
  }

  /** Hands out the gates due within the lookahead. */
  tick(now: number) { this.send(now); }

  protected onParam(k: string, v: number) {
    const i = Number(k.slice(1)) - 1;
    if (k.startsWith('r') && this.ch[i]) this.ch[i].ratio = RATIOS[Math.round(v)] ?? 1;
  }

  /** Sends every output's edges due before now + LOOKAHEAD. */
  private send(now: number) {
    this.ch.forEach((r, i) => {
      for (const e of r.due(now + LOOKAHEAD)) {
        this.sendGate('o' + CHANNELS[i], e.on, e.t);
        this.lit[i][e.on ? 'on' : 'off'] = e.t;
      }
    });
  }
}

/** One output's ratio knob, the ratio as text, and a light that shows its gates. */
function DivChannel({ c }: { c: Channel }) {
  const { mod } = usePanel();
  const audio = useAudio<DivAudio>();
  const led = useRef<HTMLSpanElement>(null);
  useRaf(() => led.current?.classList.toggle('lit', !!audio()?.isHigh(c)));
  return (
    <div className="divch">
      <K p={'r' + c} size="sm" />
      <div className="divread">
        <span className="divval">{ratioLabel(RATIOS[Math.round(mod.params['r' + c] ?? 8)] ?? 1)}</span>
        <span className="sled" ref={led} title={`Output ${c}`} />
      </div>
    </div>
  );
}

function DivPanel() {
  return <>
    <div className="divgrid">{CHANNELS.map(c => <DivChannel key={c} c={c} />)}</div>
    <Grow />
    <PortRow><Ins cols={1}><J p="clk" /><J p="reset" /></Ins><Outs cols={2}>{CHANNELS.map(c => <J key={c} p={'o' + c} out />)}</Outs></PortRow>
  </>;
}

const div: ModuleSpec = {
  def: {
    type: 'div', name: 'DIV', full: 'Clock divider and multiplier', hp: 8, color: moduleColor('div'),
    params: CHANNELS.map(c => param('r' + c, `Ratio ${c}`, 0, RATIOS.length - 1, RATIOS.indexOf(DEFAULTS[c]), {
      step: 1, fmt: v => ratioLabel(RATIOS[Math.round(v)] ?? 1),
    })),
    inputs: [port('clk', 'Clock', 'gate'), port('reset', 'Reset', 'gate')],
    outputs: CHANNELS.map(c => port('o' + c, `Out ${c}`, 'gate')),
  },
  doc: {
    purpose: 'Turns one clock into slower and faster ones, at four ratios of your choice.',
    about: 'A clock divider and multiplier. Each of the four outputs runs at its own ratio of the clock at Clock In, from ÷16 (one gate every sixteen clocks) through ×1 to ×16 (sixteen gates per clock). A division counts clocks; a multiplication measures the time between two clocks and spreads its gates evenly across it, starting again on every clock so it never drifts. Every gate is half its period long. Reset starts the count again, so the next clock starts a gate on every divided output. Any gate source works as the clock: CLOCK, a sequencer’s gate, TRIGS, EUCLID, or a voltage.',
    params: Object.fromEntries(CHANNELS.map(c => ['r' + c, `Ratio of Out ${c} to the clock, from ÷16 through ×1 to ×16.`])),
    inputs: {
      clk: 'The clock: each rising gate is one clock.',
      reset: 'A gate here starts the divisions from the beginning: the next clock starts a gate on every output.',
    },
    outputs: Object.fromEntries(CHANNELS.map(c => ['o' + c, `Gates at Ratio ${c} of the clock.`])),
    usage: [
      'Patch CLOCK ×1 into Clock In and the outputs into drum triggers: a kick on ÷1, a hat on ×2, a crash on ÷8.',
      'Patch a sequencer’s gate into Clock In to get a rhythm that follows the sequence at a slower or faster pace.',
      'Patch CLOCK Reset into Reset, so the divisions start together with the sequencers.',
    ],
    tips: [
      'Odd ratios such as ÷3, ÷5 and ÷7 against the beat make long, shifting polyrhythms.',
      'A multiplication needs two clocks to measure the tempo: at the very first clock it gives one short gate.',
      'When the clock speeds up or slows down, a multiplied output follows from the next clock.',
    ],
  },
  audio: DivAudio,
  Panel: DivPanel,
};

export default div;
