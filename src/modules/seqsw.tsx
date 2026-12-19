// SEQ-SW: sequential switch. Each clock moves it on one step, in order or at random: the step chooses
// which of four inputs reaches Out (4 → 1), and which of four outputs In goes to (1 → 4).
import { useRef } from 'react';
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { openPath, SwitchStepper, SwitchTimeline } from '../audio/switchRouting';
import { param, port, toggle } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { useAudio, usePanel } from '../ui/context';
import { Grow, Ins, J, K, Outs, PortRow, T } from '../ui/controls';
import { useRaf } from '../ui/hooks';
import { moduleColor } from '../core/moduleGroups';

const STEPS = [1, 2, 3, 4] as const;

/** Sequential switch audio. Public so the panel can show the step and jump to one. */
export class SeqSwAudio extends AudioModule {
  /** 4 → 1: each input to Out. */
  private readonly merge: GainNode[];
  /** 1 → 4: In to each output. */
  private readonly split: GainNode[];
  private readonly stepper = new SwitchStepper();
  private readonly shown = new SwitchTimeline(0);

  /** Creates both halves, starting on step 1. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    const out = this.gain(1);
    this.output('out', out);
    this.merge = STEPS.map((s, i) => { const g = this.gain(i === 0 ? 1 : 0); this.input('i' + s).connect(g).connect(out); return g; });
    const inp = this.input('in');
    this.split = STEPS.map((s, i) => { const g = this.gain(i === 0 ? 1 : 0); inp.connect(g); this.output('o' + s, g); return g; });
    this.gateInput('clk', (on, t) => { if (on) this.go(this.stepper.clock(this.params.steps, this.params.rnd >= 0.5), t); });
    this.gateInput('reset', (on, t) => { if (on) { this.stepper.reset(); this.go(0, t); } });
  }

  /** The step open now, from 0. */
  openStep() { return this.shown.at(this.ctx.currentTime); }

  /** Jumps to step s at once (a step light was clicked). */
  jump(s: number) { this.stepper.jump(s); this.go(s, this.ctx.currentTime); }

  /** Opens step s from time t. */
  private go(s: number, t: number) {
    t = Math.max(t, this.ctx.currentTime);
    if (s === this.shown.latest) return;
    this.shown.set(s, t);
    openPath(this.merge, s, t);
    openPath(this.split, s, t);
  }
}

/** The step lights, one per step; clicking one jumps there. Steps beyond Steps are dimmed. */
function StepLights({ steps }: { steps: number }) {
  const audio = useAudio<SeqSwAudio>();
  const leds = useRef<(HTMLSpanElement | null)[]>([]);
  useRaf(() => {
    const s = audio()?.openStep() ?? 0;
    leds.current.forEach((l, i) => l?.classList.toggle('lit', i === s));
  });
  return (
    <div className="seqswleds">
      {STEPS.map((s, i) => (
        <button key={s} className={'seqswstep' + (i < steps ? '' : ' off')} aria-label={`Go to step ${s}`} title={`Step ${s}: click to go there`}
          onClick={() => audio()?.jump(i)}>
          <span className="sled" ref={el => { leds.current[i] = el; }} />{s}
        </button>
      ))}
    </div>
  );
}

function SeqSwPanel() {
  const { mod } = usePanel();
  return <>
    <div className="seqswtop"><K p="steps" size="sm" /><T p="rnd" labels={['Random', 'Random']} /></div>
    <StepLights steps={Math.round(mod.params.steps ?? 4)} />
    <Grow />
    <PortRow><Ins cols={3}><J p="clk" /><J p="reset" /><J p="in" /></Ins><Outs cols={1}><J p="out" out /></Outs></PortRow>
    <PortRow><Ins cols={4}>{STEPS.map(s => <J key={s} p={'i' + s} />)}</Ins></PortRow>
    <PortRow><Outs cols={4}>{STEPS.map(s => <J key={s} p={'o' + s} out />)}</Outs></PortRow>
  </>;
}

const seqsw: ModuleSpec = {
  def: {
    type: 'seqsw', name: 'SEQ-SW', full: 'Sequential switch', hp: 10, color: moduleColor('seqsw'),
    params: [param('steps', 'Steps', 2, 4, 4, { step: 1, fmt: v => `${Math.round(v)} steps` }), toggle('rnd', 'Random')],
    inputs: [port('clk', 'Clock', 'gate'), port('reset', 'Reset', 'gate'), ...STEPS.map(s => port('i' + s, 'In ' + s, 'cv')), port('in', 'In', 'cv')],
    outputs: [port('out', 'Out', 'cv'), ...STEPS.map(s => port('o' + s, 'Out ' + s, 'cv'))],
  },
  doc: {
    purpose: 'Steps through up to four signals, or sends one signal to four places in turn, on each clock.',
    about: 'A sequential switch, a classic routing utility for generative patches. Each clock at Clock moves it on one step, through the first 2, 3 or 4 steps and round again, or with Random to any other step. Both halves follow the same step: In 1–4 take turns reaching Out (four into one), and In goes to Out 1–4 in turn (one into four). Reset goes back to step 1, and the next clock stays there. Click a step light to go to that step. Switching fades over a couple of milliseconds, so audio does not click. Any signal works: audio, pitch, gates and control voltages.',
    params: {
      steps: 'How many steps it goes through before starting again: 2, 3 or 4.',
      rnd: 'Random: each clock goes to any other step at random, instead of the next one.',
    },
    inputs: {
      clk: 'Each rising gate moves on one step.',
      reset: 'Goes back to step 1; the next clock stays there.',
      i1: 'Reaches Out on step 1.', i2: 'Reaches Out on step 2.', i3: 'Reaches Out on step 3.', i4: 'Reaches Out on step 4.',
      in: 'Goes to the output of the current step.',
    },
    outputs: {
      out: 'The input of the current step.',
      o1: 'In, on step 1.', o2: 'In, on step 2.', o3: 'In, on step 3.', o4: 'In, on step 4.',
    },
    usage: [
      'Patch four VCOs or SEQ pitches into In 1–4, Out into a filter, and a clock into Clock: each beat plays the next one.',
      'Patch a drum trigger into In and Out 1–4 into four drums, so the beat moves from drum to drum.',
      'Patch DIV ÷4 into Clock to change the signal every bar instead of every beat.',
    ],
    tips: [
      'Patch four constant voltages, such as from ATTEN or SCENES, into In 1–4, and Out makes a four-step sequence.',
      'With Random on, a pitch sequence through SEQ-SW turns into an endless melody from four notes.',
    ],
  },
  audio: SeqSwAudio,
  Panel: SeqSwPanel,
};

export default seqsw;
