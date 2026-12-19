// SWITCH: A/B switch. Picks one of two signals for its output (2 → 1), and at the same time sends one
// signal to one of two outputs (1 → 2). The button, or a gate at Sel, chooses A or B.
import { useRef } from 'react';
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { openPath, SwitchTimeline } from '../audio/switchRouting';
import { port, toggle } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { useAudio } from '../ui/context';
import { Grow, Ins, J, Outs, PortRow, T } from '../ui/controls';
import { useRaf } from '../ui/hooks';
import { moduleColor } from '../core/moduleGroups';

/** Path 0 is A, path 1 is B. */
type Side = 0 | 1;

/** A/B switch audio. Public so the panel's lights can show which side is open. */
export class SwitchAudio extends AudioModule {
  /** 2 → 1: A to Out, B to Out. */
  private readonly merge: GainNode[];
  /** 1 → 2: In to Out A, In to Out B. */
  private readonly split: GainNode[];
  private readonly side = new SwitchTimeline(0);
  /** Whether the gate at Sel is high, and the side it has flipped to in toggle mode. */
  private gateHigh = false;
  private flipped = false;

  /** Creates both halves, starting on A. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    const out = this.gain(1);
    this.output('out', out);
    this.merge = ['a', 'b'].map((p, i) => { const g = this.gain(i === 0 ? 1 : 0); this.input(p).connect(g).connect(out); return g; });
    const inp = this.input('in');
    this.split = ['oa', 'ob'].map((p, i) => { const g = this.gain(i === 0 ? 1 : 0); inp.connect(g); this.output(p, g); return g; });
    this.gateInput('sel', (on, t) => {
      if (on === this.gateHigh) return;
      this.gateHigh = on;
      if (on) this.flipped = !this.flipped;
      this.apply(t);
    });
  }

  /** The side open now: 0 for A, 1 for B. */
  openSide(): Side { return this.side.at(this.ctx.currentTime) as Side; }

  protected onParam(k: string) {
    if (k === 'tgl') this.flipped = false; // a new mode starts from the button's side
    if (k === 'pick' || k === 'tgl') this.apply(this.ctx.currentTime);
  }

  /** The side chosen: the button, turned over while Sel is high (or, in toggle mode, by every other gate). */
  private chosen(): Side {
    const held = this.params.tgl >= 0.5 ? this.flipped : this.gateHigh;
    return ((this.params.pick >= 0.5 ? 1 : 0) ^ (held ? 1 : 0)) as Side;
  }

  /** Opens the chosen side from time t, if it is not open already. */
  private apply(t: number) {
    if (!this.merge) return; // parameters applied before the constructor finished
    const s = this.chosen();
    if (s === this.side.latest) return;
    t = Math.max(t, this.ctx.currentTime);
    this.side.set(s, t);
    openPath(this.merge, s, t);
    openPath(this.split, s, t);
  }
}

/** The A and B lights. */
function SideLeds() {
  const audio = useAudio<SwitchAudio>();
  const a = useRef<HTMLSpanElement>(null), b = useRef<HTMLSpanElement>(null);
  useRaf(() => {
    const s = audio()?.openSide() ?? 0;
    a.current?.classList.toggle('lit', s === 0);
    b.current?.classList.toggle('lit', s === 1);
  });
  return <div className="swleds"><span className="sled" ref={a} title="A open" /><b>A</b><span className="sled" ref={b} title="B open" /><b>B</b></div>;
}

function SwitchPanel() {
  return <>
    <SideLeds />
    <div className="swbtns"><T p="pick" labels={['A', 'B']} /><T p="tgl" labels={['Hold', 'Toggle']} /></div>
    <Grow />
    <PortRow><Ins cols={1}><J p="sel" /></Ins></PortRow>
    <PortRow><Ins cols={2}><J p="a" /><J p="b" /></Ins><Outs cols={1}><J p="out" out /></Outs></PortRow>
    <PortRow><Ins cols={1}><J p="in" /></Ins><Outs cols={2}><J p="oa" out /><J p="ob" out /></Outs></PortRow>
  </>;
}

const sw: ModuleSpec = {
  def: {
    type: 'switch', name: 'SWITCH', full: 'A/B switch', hp: 8, color: moduleColor('switch'),
    params: [toggle('pick', 'Side'), toggle('tgl', 'Toggle mode')],
    inputs: [port('sel', 'Sel', 'gate'), port('a', 'A', 'cv'), port('b', 'B', 'cv'), port('in', 'In', 'cv')],
    outputs: [port('out', 'Out', 'cv'), port('oa', 'Out A', 'cv'), port('ob', 'Out B', 'cv')],
  },
  doc: {
    purpose: 'Chooses between two signals, or sends one signal one of two ways, with a button or a gate.',
    about: 'An A/B switch with two halves that always point the same way. The upper half picks A or B for Out (two into one); the lower half sends In to Out A or Out B (one into two). The button chooses the side. A gate at Sel turns the choice over: in Hold mode for as long as the gate is high, in Toggle mode at every gate, so gates take turns between A and B. Switching fades over a couple of milliseconds, so audio does not click. Any signal works: audio, pitch, gates and control voltages.',
    params: {
      pick: 'The side that is open while Sel is low: A or B.',
      tgl: 'Hold: a gate at Sel turns the choice over while it is high. Toggle: every gate at Sel turns it over and it stays that way.',
    },
    inputs: {
      sel: 'A gate that turns the choice over, as Hold or Toggle mode says.',
      a: 'Reaches Out while side A is open.',
      b: 'Reaches Out while side B is open.',
      in: 'Goes to Out A or Out B, whichever side is open.',
    },
    outputs: {
      out: 'A or B, whichever side is open.',
      oa: 'In, while side A is open; silent otherwise.',
      ob: 'In, while side B is open; silent otherwise.',
    },
    usage: [
      'Patch two oscillators into A and B and Out into the filter, then press the button to swap between them.',
      'Patch a sequencer’s gate into Sel in Toggle mode, so the notes take turns between two sounds.',
      'Patch a sound into In and Out A and Out B into two effects, then switch which one it goes through.',
    ],
    tips: [
      'In Hold mode, patch a slow LFO’s Sqr into Sel to swap between two patterns or sounds every few bars.',
      'Patch COIN’s latched outputs into Sel for a switch that flips at random.',
    ],
  },
  audio: SwitchAudio,
  Panel: SwitchPanel,
};

export default sw;
