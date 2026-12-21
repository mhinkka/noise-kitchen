// SEQ-8: eight-step sequencer.
import { useRef } from 'react';
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { PlannedVolts } from '../audio/plannedVolts';
import { SongFollower, type RunMode } from '../audio/songClock';
import { noteName, param, port, runParam, tempoParam, toggle, wrap } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { usePanel, useAudio } from '../ui/context';
import { TempoK } from '../ui/tempoKnob';
import { Grow, J, K, Knobs, Outs, T } from '../ui/controls';
import { useRaf } from '../ui/hooks';
import { moduleColor } from '../core/moduleGroups';
import { changedKnob } from '../core/undoLabels';

const STEPS = 8;
const STEP_IDS = Array.from({ length: STEPS }, (_, i) => i);
const DEFAULT_PITCH = [0, 0, 12, 0, 7, 3, 10, 5];
const DEFAULT_GATE = [1, 1, 0, 1, 1, 1, 0, 1];
/** How far ahead steps are scheduled, in seconds. Longer than the engine tick so nothing is missed. */
const LOOKAHEAD = 0.12;

/** Sequencer audio: schedules steps ahead on the audio clock. Public so its panel can show the playing step. */
export class SeqAudio extends AudioModule {
  private readonly pitch: ConstantSourceNode;
  private readonly planned = new PlannedVolts();
  private step = 0;
  private next = 0;
  private mode: RunMode = 'off';
  private readonly song: SongFollower;
  /** [time, step] of recently scheduled steps, for the step lights. */
  private marks: [number, number][] = [];

  /** Creates the Gate and V/Oct outputs. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.gateOutput('gate');
    this.pitch = this.output('voct', this.constant(0));
    this.song = new SongFollower(() => host.song, id);
  }

  /** Schedules the steps that fall within the lookahead window, a sixteenth note each: the song's, or its own. */
  tick(now: number) {
    const mode = this.song.mode(this.params.run >= 0.5);
    if (mode !== this.mode) {
      if (this.mode !== 'off') this.stop(now);
      this.mode = mode;
      this.step = 0;
      this.next = now + 0.05;
    }
    if (mode === 'song') for (const s of this.song.steps(4)) this.play(wrap(s.n, STEPS), s.t, s.dur);
    if (mode !== 'free') return;
    if (this.next < now) this.next = now + 0.01;
    const dur = 60 / this.params.bpm / 4;
    while (this.next < now + LOOKAHEAD) {
      this.play(this.step, this.next, dur);
      this.step = (this.step + 1) % STEPS;
      this.next += dur;
    }
  }

  /** Plays step i at time t, for a step dur seconds long. */
  private play(i: number, t: number, dur: number) {
    const P = this.params;
    this.marks.push([t, i]);
    if (this.marks.length > 2 * STEPS) this.marks.shift();
    if (P['g' + i] < 0.5) return;
    this.pitch.offset.setValueAtTime(P['p' + i] / 12, t);
    this.planned.set(0, t, P['p' + i] / 12);
    this.sendGate('gate', true, t);
    this.sendGate('gate', false, t + dur * P.len);
  }

  plannedVolts(port: string, _voice: number, t: number) { return port === 'voct' ? this.planned.at(0, t) : undefined; }

  /** The step sounding now (0–7), or −1 when stopped. */
  current() {
    if (this.mode === 'off') return -1;
    const now = this.ctx.currentTime;
    let s = -1;
    for (const [t, i] of this.marks) if (t <= now) s = i;
    return s;
  }

  private stop(now: number) {
    this.marks = [];
    this.dropGate('gate', now); // with the gates already scheduled ahead
  }
}

function SeqPanel() {
  const { mod, spec, a } = usePanel();
  const audio = useAudio<SeqAudio>();
  const leds = useRef<(HTMLSpanElement | null)[]>([]);
  useRaf(() => {
    const cur = audio()?.current() ?? -1;
    leds.current.forEach((l, i) => l?.classList.toggle('lit', i === cur));
  });
  return <>
    <Knobs cols={3}>
      <TempoK />
      <K p="len" />
      <T p="run" className="sw run" labels={['Run', 'Stop']} onToggle={() => a.engine.resume()} />
    </Knobs>
    <div className="steps">
      {STEP_IDS.map(i => {
        const on = mod.params['g' + i] >= 0.5;
        return (
          <div key={i} className="step">
            <K p={'p' + i} size="sm" />
            <span className="nn">{noteName(mod.params['p' + i])}</span>
            <button className={'gt' + (on ? ' on' : '')} aria-pressed={on} aria-label={`Gate step ${i + 1}`}
              data-tip={spec.doc.params['g' + i]} data-tip-title={`Step ${i + 1} gate: ${on ? 'on' : 'off'}`}
              onClick={() => { a.begin(changedKnob(mod, 'g' + i)); a.setParam(mod.id, 'g' + i, on ? 0 : 1); }} />
            <span className="sled" ref={el => { leds.current[i] = el; }} />
          </div>
        );
      })}
    </div>
    <Grow />
    <Outs><J p="gate" out /><J p="voct" out /></Outs>
  </>;
}

const seq: ModuleSpec = {
  def: {
    type: 'seq', name: 'SEQ-8', full: 'Step sequencer', hp: 26, color: moduleColor('seq'),
    params: [
      tempoParam(40, 240, 120),
      param('len', 'Length', 0.05, 0.95, 0.5),
      runParam(),
      ...STEP_IDS.map(i => param('p' + i, 'Step ' + (i + 1), -12, 24, DEFAULT_PITCH[i], { step: 1, fmt: noteName })),
      ...STEP_IDS.map(i => toggle('g' + i, 'Gate ' + (i + 1), DEFAULT_GATE[i] as 0 | 1)),
    ],
    inputs: [],
    outputs: [port('gate', 'Gate', 'gate'), port('voct', 'V/Oct', 'cv')],
  },
  doc: {
    purpose: 'Plays an eight-step melody or bass line by itself.',
    about: 'An eight-step sequencer that plays a repeating pattern in sixteenth notes. Each step has its own pitch and an on/off gate, so it can play a bass line or riff on its own while you turn knobs elsewhere in the rack.',
    params: {
      bpm: 'Tempo in beats per minute. Each step is a sixteenth note. While the song plays, the sequence keeps to the song’s tempo instead.',
      len: 'Gate length, as a share of each step. Short values give staccato, plucky notes; long values let notes sustain.',
      run: 'Starts and stops the sequence. The red light under the steps shows which step is playing.',
      ...Object.fromEntries(STEP_IDS.map(i => ['p' + i, `Pitch of step ${i + 1}, in semitones from C4 (one octave down to two up). The note name shows under the knob.`])),
      ...Object.fromEntries(STEP_IDS.map(i => ['g' + i, `Turns step ${i + 1} on or off. A step that is off stays silent and keeps the previous pitch.`])),
    },
    inputs: {},
    outputs: {
      gate: 'A 10 V gate for every active step, lasting the set Length. Patch it into ADSR Gate.',
      voct: 'The current step’s pitch, 1 volt per octave. Patch it into VCO V/Oct.',
    },
    usage: [
      'Patch Gate into an ADSR Gate input and V/Oct into a VCO V/Oct input, in place of the KEYS cables.',
      'Press Run, then set each step’s pitch with its small knob and toggle steps on and off with the buttons beneath.',
      'Load the Acid sequence preset for a ready-made example.',
    ],
    tips: ['Keep the KEYS cables in place and Ctrl or ⌘ drag a second cable into the same ADSR Gate and VCO V/Oct: you can then play along with the sequence. Two V/Oct cables add up, so KEYS transposes the pattern.'],
  },
  audio: SeqAudio,
  Panel: SeqPanel,
};

export default seq;
