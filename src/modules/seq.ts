// SEQ-8: eight-step sequencer.
import { type AudioHost, AudioModule } from '../audio/AudioModule';
import type { FedSignal } from '../audio/fedSignal';
import { PlannedVolts } from '../audio/plannedVolts';
import { Transposer } from '../audio/transposer';
import { SongFollower, type RunMode } from '../audio/songClock';
import { noteName, param, port, runParam, RUN_LIGHT, tempoParam, toggle, wrap } from '../core/params';
import { TRANSPOSE_JACK, transposeDocs, transposeJackDoc, transposeParams, transposePort } from '../core/transpose';
import type { ModuleSpec } from '../core/types';
import { moduleColor } from '../core/moduleGroups';

const STEPS = 8;
/** The steps, from 0. */
export const STEP_IDS = Array.from({ length: STEPS }, (_, i) => i);
const DEFAULT_PITCH = [0, 0, 12, 0, 7, 3, 10, 5];
const DEFAULT_GATE = [1, 1, 0, 1, 1, 1, 0, 1];
/** How far ahead steps are scheduled, in seconds. Longer than the engine tick so nothing is missed. */
const LOOKAHEAD = 0.12;
/** How long before a gate of a clocked step closes it is told so, in seconds: not longer, as the next clock may come early. */
const CLOSING = 0.05;
/** A clock that has not come for this long, in seconds, does not tell how long a step is. */
const SLOWEST = 5;

/** Sequencer audio: schedules steps ahead on the audio clock. Public so its panel can show the playing step. */
export class SeqAudio extends AudioModule {
  private readonly pitch: ConstantSourceNode;
  private readonly planned = new PlannedVolts();
  private step = 0;
  private next = 0;
  private mode: RunMode = 'off';
  private readonly moved: Transposer;
  private readonly song: SongFollower;
  /** [time, step] of recently scheduled steps, for the step lights. */
  private marks: [number, number][] = [];
  /** When the last clock came, and when the gate it opened is to close. */
  private clockAt = -Infinity;
  private closeAt = Infinity;

  /** Creates the Gate and V/Oct outputs. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    this.gateOutput('gate');
    this.pitch = this.constant(0);
    const out = this.output('voct', this.gain(1));
    this.pitch.connect(out);
    this.input(TRANSPOSE_JACK).connect(out);
    this.moved = new Transposer(host, id, this.params);
    this.song = new SongFollower(() => host.song, id);
    this.countInput('clk', (on, t) => { if (on) this.clockedAt(Math.max(t, this.ctx.currentTime)); });
    this.countInput('reset', (on, t) => { if (on) this.reset(Math.max(t, this.ctx.currentTime)); });
  }

  /** What runs it now, for the light of its Run button. */
  ranBy() { return this.song.ranBy(this.ctx.currentTime); }

  /** While the song plays, it stands in for a clock. */
  fed(p: string): FedSignal | null {
    return p === 'clk' ? (this.isPatched('clk') ? null : this.song.clock(4)) : p === TRANSPOSE_JACK ? this.moved.fed(this.ctx.currentTime) : null;
  }

  /** Schedules the steps that fall within the lookahead window, a sixteenth note each: the song's, or its own. A clock patched in has the say in place of both. */
  tick(now: number) {
    if (this.closeAt < now + CLOSING) this.close(this.closeAt);
    const mode = this.song.mode(this.params.run >= 0.5, this.isPatched('clk'));
    if (mode !== this.mode) {
      if (this.mode !== 'off') this.stop(now);
      this.mode = mode;
      this.moved.reset();
      this.step = 0;
      this.next = now + 0.05;
    }
    if (mode === 'song') for (const s of this.song.steps(4)) this.quietly(s.quiet, () => this.play(wrap(s.n, STEPS), s.t, s.dur));
    if (mode !== 'free') return;
    if (this.next < now) this.next = now + 0.01;
    const dur = 60 / this.params.bpm / 4;
    while (this.next < now + LOOKAHEAD) {
      this.play(this.step, this.next, dur);
      this.step = (this.step + 1) % STEPS;
      this.next += dur;
    }
  }

  /** A clock at time t plays the next step. Its gate is as long as the time since the last clock says, and closes at the next at the latest. */
  private clockedAt(t: number) {
    if (!this.unheard) this.song.clockCame(t);
    const since = t - this.clockAt, dur = since > 0 && since < SLOWEST ? since : 60 / this.params.bpm / 4;
    this.clockAt = t;
    if (this.closeAt < Infinity) this.close(Math.min(this.closeAt, t));
    if (this.strike(this.step, t)) this.closeAt = t + dur * this.params.len;
    this.step = (this.step + 1) % STEPS;
  }

  /** Closes the gate of a clocked step. */
  private close(t: number) {
    this.closeAt = Infinity;
    this.sendGate('gate', false, t);
  }

  /** Makes step 1 the next, at time t or with the next clock. */
  private reset(t: number) {
    this.step = 0;
    this.song.reset();
    this.next = t + 0.005;
  }

  /** Plays step i at time t, for a step dur seconds long. */
  private play(i: number, t: number, dur: number) {
    if (this.strike(i, t)) this.sendGate('gate', false, t + dur * this.params.len);
  }

  /** Goes to step i at time t and opens its gate, if it is on. Says whether it is. */
  private strike(i: number, t: number): boolean {
    const P = this.params;
    this.marks.push([t, i]);
    if (this.marks.length > 2 * STEPS) this.marks.shift();
    if (P['g' + i] < 0.5) return false;
    if (this.unheard) { this.sendGate('gate', true, t); return false; } // the pitch stays, as the last note may still ring
    const volts = P['p' + i] / 12 + this.moved.at(t);
    this.pitch.offset.setValueAtTime(volts, t);
    this.planned.set(0, t, volts);
    this.sendGate('gate', true, t);
    return true;
  }

  plannedVolts(port: string, _voice: number, t: number) {
    return port === 'voct' ? this.moved.planned(this.planned.at(0, t), this.isPatched(TRANSPOSE_JACK), t) : undefined;
  }

  /** The step sounding now (0–7), or −1 when stopped. */
  current() {
    if (this.mode === 'off' && !this.isPatched('clk')) return -1;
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

const seq: ModuleSpec = {
  def: {
    type: 'seq', name: 'SEQ-8', full: 'Step sequencer', hp: 26, color: moduleColor('seq'), inTime: { unless: 'clk' },
    params: [
      tempoParam(40, 240, 120),
      param('len', 'Length', 0.05, 0.95, 0.5),
      runParam(),
      ...transposeParams(),
      ...STEP_IDS.map(i => param('p' + i, 'Step ' + (i + 1), -12, 24, DEFAULT_PITCH[i], { step: 1, fmt: noteName })),
      ...STEP_IDS.map(i => toggle('g' + i, 'Gate ' + (i + 1), DEFAULT_GATE[i] as 0 | 1)),
    ],
    inputs: [port('clk', 'Clk', 'gate'), port('reset', 'Reset', 'gate'), transposePort()],
    outputs: [port('gate', 'Gate', 'gate'), port('voct', 'V/Oct', 'cv')],
  },
  doc: {
    purpose: 'Plays an eight-step melody or bass line by itself.',
    about: 'An eight-step sequencer that plays a repeating pattern in sixteenth notes. Each step has its own pitch and an on/off gate, so it can play a bass line or riff on its own while you turn knobs elsewhere in the rack.',
    params: {
      bpm: 'Tempo in beats per minute. Each step is a sixteenth note. While the song plays, the sequence keeps to the song’s tempo instead. Ignored while Clk is patched.',
      len: 'Gate length, as a share of each step. Short values give staccato, plucky notes; long values let notes sustain.',
      run: 'Starts and stops the sequence. The red light under the steps shows which step is playing. With Clk patched, the clock drives it instead.' + RUN_LIGHT,
      ...transposeDocs(),
      ...Object.fromEntries(STEP_IDS.map(i => ['p' + i, `Pitch of step ${i + 1}, in semitones from C4 (one octave down to two up). The note name shows under the knob.`])),
      ...Object.fromEntries(STEP_IDS.map(i => ['g' + i, `Turns step ${i + 1} on or off. A step that is off stays silent and keeps the previous pitch.`])),
    },
    inputs: {
      clk: 'Steps the sequence from outside, one step per rising edge, whatever Run and the song say. Patch CLOCK, DIV, TRACK IN or a gate pattern here. Length goes by the time between the clocks.',
      reset: 'Goes back to step 1 with the next step.',
      [TRANSPOSE_JACK]: transposeJackDoc(),
    },
    outputs: {
      gate: 'A 10 V gate for every active step, lasting the set Length. Patch it into ADSR Gate.',
      voct: 'The current step’s pitch, 1 volt per octave. Patch it into VCO V/Oct.',
    },
    usage: [
      'Patch Gate into an ADSR Gate input and V/Oct into a VCO V/Oct input, in place of the KEYS cables.',
      'Press Run, then set each step’s pitch with its small knob and toggle steps on and off with the buttons beneath.',
      'Load the Acid sequence preset for a ready-made example.',
    ],
    tips: ['Keep the KEYS cables in place and Ctrl or ⌘ drag a second cable into the same ADSR Gate and VCO V/Oct: you can then play along with the sequence. Two V/Oct cables add up, so KEYS transposes the pattern: switch Note off then, or it moves twice.'],
  },
  audio: SeqAudio,
};

export default seq;
