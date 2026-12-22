// SEQ-3x8: an eight-step sequencer with three rows of control voltages, a trigger row, one gate
// output per step, an internal or external clock, and run, reset and step-count control.
import { useRef } from 'react';
import { PlannedVolts } from '../audio/plannedVolts';
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { SongFollower, type RunMode } from '../audio/songClock';
import { bip, clamp, wrap, noteName, param, port, runParam, tempoParam, toggle } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { usePanel, useAudio } from '../ui/context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow, T } from '../ui/controls';
import { useRaf } from '../ui/hooks';
import { TempoK } from '../ui/tempoKnob';
import { moduleColor } from '../core/moduleGroups';
import { changedKnob } from '../core/undoLabels';

const STEPS = 8;
const STEP_IDS = Array.from({ length: STEPS }, (_, i) => i);
/** The three CV rows: parameter prefix and output port. */
const ROWS = [{ p: 'a', out: 'cv1' }, { p: 'b', out: 'cv2' }, { p: 'c', out: 'cv3' }] as const;
/** Output voltage ranges of the CV knobs: [lowest, highest] in volts. */
const RANGES: [number, number][] = [[0, 10], [-5, 5], [0, 5], [-2, 2], [0, 2], [-1, 1], [0, 1], [-10, 10]];
const RANGE_NAMES = RANGES.map(([lo, hi]) => (lo < 0 ? `±${hi} V` : `0–${hi} V`));
/** Default pattern: row 1 a minor riff (on the 0–2 V range, in 24ths), row 2 a rising ramp, row 3 accents. */
const DEFAULT_A = [0, 0, 12, 0, 7, 3, 10, 5].map(s => s / 24);
const DEFAULT_B = STEP_IDS.map(i => i / 7);
const DEFAULT_C = [1, 0.3, 0.6, 0.3, 1, 0.3, 0.6, 0.3];
/** How far ahead clocks are scheduled, in seconds. Longer than the engine tick so nothing is missed. */
const LOOKAHEAD = 0.12;
/** Length of TRIG, RUN and RESET pulses, in seconds. */
const PULSE = 0.001;
/** Volts per extra step on the STEPS input and output: 10 V adds eight steps. */
const STEP_VOLTS = 1.25;

/** Sequencer audio: clocks and outputs scheduled ahead on the audio clock. Public so its panel can show the step. */
export class Seq3Audio extends AudioModule {
  private readonly cvs: ConstantSourceNode[];
  private readonly stepsOut: ConstantSourceNode;
  private readonly tempoIn: AnalyserNode;
  private readonly stepsIn: AnalyserNode;
  private readonly probe = new Float32Array(1);
  private step = 0;
  /** True after a start or reset: the next clock plays step 1 instead of advancing. */
  private fresh = true;
  private next = 0;
  private running = false;
  /** What gives the steps while no clock is patched. */
  private mode: RunMode = 'off';
  private readonly song: SongFollower;
  private readonly planned = new PlannedVolts();
  /** Flipped by each trigger on the RUN input, which toggles the run state like the button. */
  private runFlip = false;
  /** Time the last step began, for the step lights. */
  private marks: [number, number][] = [];

  /** Creates the jacks and starts the outputs at step 1. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.gateOutput('trig');
    this.cvs = ROWS.map(r => this.output(r.out, this.constant(0)));
    STEP_IDS.forEach(i => this.gateOutput('s' + i));
    this.gateOutput('clk');
    this.gateOutput('reset');
    this.gateOutput('run');
    this.stepsOut = this.output('steps', this.constant(0));
    this.tempoIn = this.analyser(this.input('tempo'), 32);
    this.stepsIn = this.analyser(this.input('steps'), 32);
    this.gateInput('clk', (on, t) => this.externalClock(on, t));
    this.gateInput('reset', (on, t) => { if (on) this.reset(Math.max(t, this.ctx.currentTime)); });
    this.gateInput('run', (on, t) => { if (on) this.toggleRun(Math.max(t, this.ctx.currentTime)); });
    this.song = new SongFollower(() => host.song, id);
    this.show(0, this.ctx.currentTime);
  }

  /** Whether the sequencer is running, after the button and the RUN input. */
  isRunning() { return this.running; }

  /** The step playing now (0–7). */
  current() {
    const now = this.ctx.currentTime;
    let s = this.marks[0]?.[1] ?? this.step;
    for (const [t, i] of this.marks) if (t <= now) s = i;
    return s;
  }

  /** Goes back to step 1 at once, as the Reset button and input do. */
  reset(t = this.ctx.currentTime) {
    this.fresh = true;
    this.song.reset();
    this.next = Math.max(t, this.ctx.currentTime) + 0.005; // the internal clock restarts its phase too
    this.pulse('reset', t);
    this.show(0, t);
  }

  /** Schedules the internal clocks within the lookahead window, and follows the run state. */
  tick(now: number) {
    const on = (this.params.run >= 0.5) !== this.runFlip;
    // A patched clock wins over the song, which then neither steps the sequencer nor stops it
    const mode = this.isPatched('clk') ? (on ? 'free' : 'off') : this.song.mode(on);
    const run = mode !== 'off';
    if (mode !== this.mode) {
      if (this.mode !== 'off') { this.dropGate('trig', now); this.dropGate('clk', now); }
      this.mode = mode;
      this.next = now + 0.02;
    }
    if (run !== this.running) {
      this.running = run;
      this.pulse('run', now);
    }
    this.stepsOut.offset.setValueAtTime((this.count() - 1) * STEP_VOLTS, now);
    if (!run || this.isPatched('clk')) return;
    if (mode === 'song') {
      for (const s of this.song.steps(4)) this.tempoStep(s.t, s.dur, s.n);
      return;
    }
    if (this.next < now) this.next = now + 0.01;
    const dur = 60 / this.tempo() / 4; // one step per sixteenth note
    while (this.next < now + LOOKAHEAD) {
      this.tempoStep(this.next, dur);
      this.next += dur;
    }
  }

  /** One step of a tempo, the song's or its own, dur seconds long. at: see clock(). */
  private tempoStep(t: number, dur: number, at?: number) {
    this.clock(t, at);
    if (this.params.thru >= 0.5 && this.params['t' + this.step] >= 0.5) this.sendGate('trig', false, t + dur / 2);
    this.sendGate('clk', true, t);
    this.sendGate('clk', false, t + dur / 2);
  }

  protected onParam(k: string) {
    // Knob changes reach the outputs at once, also while stopped
    if (/^[abc]\d$/.test(k) || k === 'range' || k === 'snap') this.setCvs(this.step, this.ctx.currentTime);
  }

  /** Steps in the pattern: the knob plus the STEPS input. */
  private count() {
    return clamp(Math.round(this.params.steps + this.read(this.stepsIn) / STEP_VOLTS), 1, STEPS);
  }

  /** Internal tempo in bpm: the knob, raised one octave per volt on the TEMPO input times its attenuverter. */
  private tempo() {
    return clamp(this.params.bpm * 2 ** (this.read(this.tempoIn) * this.params.tcv), 10, 1200);
  }

  /** The latest voltage on an input. */
  private read(a: AnalyserNode) {
    a.getFloatTimeDomainData(this.probe);
    return this.probe[0] || 0;
  }

  /** One clock at time t: plays step 1 after a start or reset, otherwise moves on a step. at: the step to play instead, counted from the start of the song. */
  private clock(t: number, at?: number) {
    if (!this.running) return;
    const count = this.count();
    let s = this.fresh ? 0 : this.step + 1;
    // In a song the place follows from the beat; a step 1 reached by playing on still counts as wrapping round
    if (at !== undefined) s = wrap(at, count) || (this.fresh ? 0 : count);
    this.fresh = false;
    if (s >= count) { s = 0; this.pulse('reset', t); } // wrapped round to step 1
    this.show(s, t);
    if (this.params['t' + s] >= 0.5) {
      this.sendGate('trig', true, t);
      if (this.params.thru < 0.5) this.sendGate('trig', false, t + PULSE);
    }
  }

  private externalClock(on: boolean, t: number) {
    t = Math.max(t, this.ctx.currentTime);
    if (on) {
      this.clock(t);
      if (this.running) this.sendGate('clk', true, t);
    } else {
      this.sendGate('clk', false, t);
      if (this.params.thru >= 0.5) this.sendGate('trig', false, t); // passthrough lasts as long as the clock
    }
  }

  private toggleRun(t: number) {
    this.runFlip = !this.runFlip;
    this.tick(t);
  }

  /** Moves the step gates and CVs to step s at time t. */
  private show(s: number, t: number) {
    if (s !== this.step || !this.marks.length) {
      this.sendGate('s' + this.step, false, t);
    }
    this.step = s;
    this.setCvs(s, t); // before the gates, whose modules may ask for the pitch
    this.sendGate('s' + s, true, t);
    this.marks.push([t, s]);
    if (this.marks.length > 2 * STEPS) this.marks.shift();
  }

  private setCvs(s: number, t: number) {
    const [lo, hi] = RANGES[Math.round(this.params.range)] ?? RANGES[0];
    ROWS.forEach((r, i) => {
      let v = lo + this.params[r.p + s] * (hi - lo);
      if (i === 0 && this.params.snap >= 0.5) v = Math.round(v * 12) / 12; // semitones on V/Oct
      this.cvs[i].offset.setValueAtTime(v, t);
      this.planned.set(i, t, v);
    });
  }

  plannedVolts(port: string, _voice: number, t: number) { const i = ROWS.findIndex(r => r.out === port); return i < 0 ? undefined : this.planned.at(i, t); }

  private pulse(port: string, t: number) {
    this.sendGate(port, true, t);
    this.sendGate(port, false, t + PULSE);
  }
}

/** Readout under a row 1 knob: the note with Snap on, otherwise the voltage. */
function readout(v: number, range: number, snap: boolean) {
  const [lo, hi] = RANGES[Math.round(range)] ?? RANGES[0];
  const volts = lo + v * (hi - lo);
  return snap ? noteName(Math.round(volts * 12)) : volts.toFixed(1);
}

function Seq3Panel() {
  const { mod, spec, a } = usePanel();
  const audio = useAudio<Seq3Audio>();
  const leds = useRef<(HTMLSpanElement | null)[]>([]);
  const runLed = useRef<HTMLSpanElement>(null);
  useRaf(() => {
    const m = audio(), cur = m?.current() ?? -1;
    leds.current.forEach((l, i) => l?.classList.toggle('lit', i === cur));
    runLed.current?.classList.toggle('lit', !!m?.isRunning());
  });
  const P = mod.params;
  return <>
    <div className="s3top">
      <Knobs cols={4}><TempoK size="sm" clock="clk" /><K p="tcv" size="sm" /><K p="steps" size="sm" /><K p="range" size="sm" /></Knobs>
      <div className="s3btns">
        <T p="run" className="sw run" labels={['Run', 'Run']} onToggle={() => a.engine.resume()} />
        <span className="sled s3run" ref={runLed} title="Running" />
        <button className="sw" data-tip-title="SEQ-3x8 Reset" data-tip={spec.doc.extra?.reset.text} onClick={() => { a.engine.resume(); audio()?.reset(); }}>Reset</button>
        <T p="thru" className="tg" labels={['Clk thru', 'Clk thru']} />
        <T p="snap" className="tg" labels={['Snap', 'Snap']} />
      </div>
    </div>
    <div className="steps s3">
      {STEP_IDS.map(i => {
        const on = P['t' + i] >= 0.5, inPattern = i < P.steps;
        return (
          <div key={i} className={'step' + (inPattern ? '' : ' off')}>
            <K p={'a' + i} size="sm" />
            <span className="nn">{readout(P['a' + i], P.range, P.snap >= 0.5)}</span>
            <K p={'b' + i} size="sm" />
            <K p={'c' + i} size="sm" />
            <div className="s3gt"><button className={'gt' + (on ? ' on' : '')} aria-pressed={on} aria-label={`Trigger step ${i + 1}`}
              data-tip={spec.doc.params['t' + i]} data-tip-title={`Step ${i + 1} trigger: ${on ? 'on' : 'off'}`}
              onClick={() => { a.begin(changedKnob(mod, 't' + i)); a.setParam(mod.id, 't' + i, on ? 0 : 1); }} />
            <span className="sled" ref={el => { leds.current[i] = el; }} /></div>
          </div>
        );
      })}
    </div>
    <div className="s3outs"><Outs cols={8}>{STEP_IDS.map(i => <J key={i} p={'s' + i} out />)}</Outs></div>
    <Grow />
    <PortRow>
      <Ins cols={5}><J p="tempo" /><J p="clk" /><J p="reset" /><J p="run" /><J p="steps" /></Ins>
      <Outs cols={8}><J p="trig" out /><J p="cv1" out /><J p="cv2" out /><J p="cv3" out /><J p="clk" out /><J p="reset" out /><J p="run" out /><J p="steps" out /></Outs>
    </PortRow>
  </>;
}

const seq3: ModuleSpec = {
  def: {
    type: 'seq3', name: 'SEQ-3x8', full: 'Three-row sequencer', hp: 36, color: moduleColor('seq3'),
    params: [
      tempoParam(30, 300, 120),
      param('tcv', 'Tempo CV', -1, 1, 1, { fmt: bip }),
      param('steps', 'Steps', 1, 8, 8, { step: 1, fmt: v => String(v) }),
      param('range', 'Range', 0, RANGES.length - 1, 4, { step: 1, fmt: v => RANGE_NAMES[Math.round(v)] }),
      runParam(),
      toggle('thru', 'Clock thru'),
      toggle('snap', 'Snap', 1),
      ...STEP_IDS.map(i => param('a' + i, `CV 1 step ${i + 1}`, 0, 1, DEFAULT_A[i])),
      ...STEP_IDS.map(i => param('b' + i, `CV 2 step ${i + 1}`, 0, 1, DEFAULT_B[i])),
      ...STEP_IDS.map(i => param('c' + i, `CV 3 step ${i + 1}`, 0, 1, DEFAULT_C[i])),
      ...STEP_IDS.map(i => toggle('t' + i, `Trigger ${i + 1}`, 1)),
    ],
    inputs: [port('tempo', 'Tempo', 'cv'), port('clk', 'Clk', 'gate'), port('reset', 'Reset', 'gate'), port('run', 'Run', 'gate'), port('steps', 'Steps', 'cv')],
    outputs: [
      ...STEP_IDS.map(i => port('s' + i, String(i + 1), 'gate')),
      port('trig', 'Trig', 'gate'), port('cv1', 'CV 1', 'cv'), port('cv2', 'CV 2', 'cv'), port('cv3', 'CV 3', 'cv'),
      port('clk', 'Clk', 'gate'), port('reset', 'Reset', 'gate'), port('run', 'Run', 'gate'), port('steps', 'Steps', 'cv'),
    ],
  },
  doc: {
    purpose: 'Eight steps with three rows of voltages: a melody plus two modulations.',
    about: 'A three-row, eight-step sequencer in the style of a classic Eurorack 3×8 sequencer. Every step has three control voltages (CV 1–3) and a trigger, and each step has its own gate output. It runs from its internal clock or an external one, and can be started, stopped, reset and shortened by voltages, so several can be chained in sync.',
    params: {
      bpm: 'Tempo of the internal clock in bpm; each step is a sixteenth note. While the song plays, the sequencer keeps to the song’s tempo instead, and Tempo CV has no effect. Ignored while a cable is in Clk.',
      tcv: 'Attenuverter for the Tempo input: at +100%, each volt doubles the tempo (1 V/oct).',
      steps: 'Number of steps in the pattern, 1–8. Steps past it are dimmed and skipped.',
      range: 'Voltage range of all the CV knobs: 0–10, ±5, 0–5, ±2, 0–2, ±1, 0–1 or ±10 V. 0–2 V gives two octaves of pitch on CV 1.',
      run: 'Starts and stops the sequencer. While stopped, clocks are ignored and the step stays put. The light beside it shows the run state, which the Run input also toggles.',
      thru: 'Clock passthrough: Trig gives a gate as long as the clock (half a step on the internal clock) instead of a 1 ms trigger. Turn it on to drive an ADSR with sustain.',
      snap: 'Rounds CV 1 to whole semitones (1/12 V), so it plays in tune into a V/Oct input. The readout under each CV 1 knob then shows the note.',
      ...Object.fromEntries(STEP_IDS.flatMap(i => ROWS.map((r, k) => [r.p + i, `CV ${k + 1} of step ${i + 1}, within the Range. Sent from the CV ${k + 1} output while the step plays.`]))),
      ...Object.fromEntries(STEP_IDS.map(i => ['t' + i, `Whether step ${i + 1} fires Trig. The step's own gate output and the CVs work either way.`])),
    },
    inputs: {
      tempo: 'Control voltage for the internal tempo, 1 V/oct scaled by Tempo CV.',
      clk: 'External clock: each trigger moves on a step. While patched, the internal clock is ignored.',
      reset: 'A trigger here goes back to step 1 at once and restarts the internal clock.',
      run: 'A trigger here toggles the run state, like the Run button.',
      steps: 'Adds steps to the Steps knob: 1.25 V per step. Patch another SEQ-3x8’s Steps output here (with this Steps knob at 1) to keep them the same length.',
    },
    outputs: {
      ...Object.fromEntries(STEP_IDS.map(i => ['s' + i, `A 10 V gate while step ${i + 1} plays.`])),
      trig: 'A 1 ms trigger at each step whose trigger button is on, or a gate with Clk thru on.',
      cv1: 'CV 1 of the playing step. With Snap on, it plays in tune into VCO V/Oct.',
      cv2: 'CV 2 of the playing step, for example for a filter cutoff.',
      cv3: 'CV 3 of the playing step, for example for an accent on a VCA.',
      clk: 'The clock: half a step long on the internal clock, or a copy of the external clock.',
      reset: 'A trigger whenever the sequence returns to step 1, by wrapping round or by a reset.',
      run: 'A trigger whenever the run state changes.',
      steps: 'The number of steps, 1.25 V per step beyond one, for another SEQ-3x8’s Steps input.',
    },
    usage: [
      'Patch CV 1 into VCO V/Oct and Trig into ADSR Gate (turn Clk thru on for a gate with sustain), then press Run.',
      'Set each step’s pitch with the top row of knobs, and switch steps’ triggers with the buttons below.',
      'Patch CV 2 into VCF Cut and CV 3 into a VCA CV for a moving filter and accents.',
    ],
    tips: [
      'Turn Steps down for odd-length patterns, such as 5 or 7 steps against a 4-beat bar.',
      'Patch the step gate outputs into drum triggers, such as MACRO Trig, for a simple drum machine.',
      'Chain two: patch Clk, Reset, Run and Steps from one into the other’s inputs to run them in sync.',
    ],
    extra: { reset: { label: 'Reset', text: 'Goes back to step 1 at once and restarts the internal clock.' } },
  },
  audio: Seq3Audio,
  Panel: Seq3Panel,
};

export default seq3;
