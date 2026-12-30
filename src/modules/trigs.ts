// TRIGS: drum trigger grid. Four rows of sixteen steps, one gate output per row.
import { type AudioHost, AudioModule } from '../audio/AudioModule';
import { SongFollower, type RunMode } from '../audio/songClock';
import { param, pct, port, runParam, RUN_LIGHT, tempoParam, toggle, wrap } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { moduleColor } from '../core/moduleGroups';

const ROWS = 4, STEPS = 16;
/** The rows, from 0. */
export const ROW_IDS = Array.from({ length: ROWS }, (_, r) => r);
/** The steps of a row, from 0. */
export const STEP_IDS = Array.from({ length: STEPS }, (_, s) => s);
/** The parameter holding one cell of the grid. */
export const cell = (r: number, s: number) => `c${r}_${s}`;
/** The output jack of a row. */
export const outOf = (r: number) => 'o' + (r + 1);
/** Starting pattern: kick on the beats, snare on 2 and 4, closed hats on eighths, row 4 empty. */
const DEFAULT: ((s: number) => boolean)[] = [s => s % 4 === 0, s => s % 8 === 4, s => s % 2 === 0, () => false];
/** How far ahead steps are scheduled on the internal clock, in seconds; longer than the engine tick. */
const LOOKAHEAD = 0.12;
/** Gate length when an external clock has not yet shown its rate, in seconds. */
const DEFAULT_GATE = 0.05;

/**
 * Trigger grid audio. It steps through the grid on its own tempo while Run is on, or one step per
 * rising edge at Clock while Clock is patched, and raises the gate of each row whose cell is lit.
 * Public so the panel can light the playing step.
 */
export class TrigsAudio extends AudioModule {
  /** The step played last, −1 before the first. */
  private pos = -1;
  /** What runs the grid while no clock is patched, and when the next step of its own tempo is due. */
  private mode: RunMode = 'off';
  private readonly song: SongFollower;
  private next = 0;
  /** Time of the last external clock edge, to size gates to the clock's rate. */
  private lastClock = -1;
  private clockGap = DEFAULT_GATE * 2;
  /** [time, step] of recently scheduled steps, for the step lights. */
  private marks: [number, number][] = [];

  /** Creates the gate outputs and the Clock and Reset inputs. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    for (const r of ROW_IDS) this.gateOutput(outOf(r));
    this.countInput('clk', (on, t) => {
      if (!on) return;
      if (!this.unheard) this.song.clockCame(t);
      if (this.lastClock >= 0 && t > this.lastClock) this.clockGap = Math.min(2, t - this.lastClock);
      this.lastClock = t;
      this.advance(t, this.clockGap / 2);
    });
    this.countInput('rst', on => { if (on) { this.pos = -1; this.song.reset(); } });
    this.song = new SongFollower(() => host.song, id);
  }

  /** What runs it now, for the light of its Run button. */
  ranBy() { return this.song.ranBy(this.ctx.currentTime); }

  /** While the song plays, it stands in for a clock. */
  fed(p: string) { return p === 'clk' && !this.isPatched('clk') ? this.song.clock(4) : null; }

  /** Schedules the steps that fall in the lookahead window, the song's or its own; does nothing while Clock is patched. */
  tick(now: number) {
    const mode = this.song.mode(this.params.run >= 0.5, this.isPatched('clk'));
    if (mode !== this.mode) {
      if (this.mode !== 'off') this.stop();
      this.mode = mode;
      this.pos = -1;
      this.next = now + 0.05;
    }
    if (mode === 'song') for (const s of this.song.steps(4)) { this.pos = wrap(s.n, this.length()) - 1; this.quietly(s.quiet, () => this.step(s.t, s.dur)); }
    if (mode !== 'free') return;
    if (this.next < now) this.next = now + 0.01;
    const dur = 60 / this.params.bpm / 4; // sixteenth notes
    while (this.next < now + LOOKAHEAD) {
      this.step(this.next, dur);
      this.next += dur;
    }
  }

  /** Moves on a step of the tempo, due at t. Swing delays every second one by up to a third of a step. */
  private step(t: number, dur: number) {
    const odd = (this.pos + 1) % 2 === 1;
    this.advance(t + (odd ? this.params.swing * dur / 3 : 0), dur / 2);
  }

  /** Steps in the pattern. */
  private length() { return Math.max(1, Math.round(this.params.len)); }

  /** Moves to the next step at time t and fires the rows lit there, with gates `gate` seconds long. */
  private advance(t: number, gate: number) {
    this.pos = (this.pos + 1) % this.length();
    this.marks.push([t, this.pos]);
    if (this.marks.length > 2 * STEPS) this.marks.shift();
    for (const r of ROW_IDS) {
      if (this.params[cell(r, this.pos)] < 0.5) continue;
      this.sendGate(outOf(r), true, t);
      this.sendGate(outOf(r), false, t + gate);
    }
  }

  /** Closes every gate, when the tempo stops. */
  private stop() {
    this.marks = [];
    const now = this.ctx.currentTime;
    for (const r of ROW_IDS) this.sendGate(outOf(r), false, now);
  }

  /** The step sounding now (0–15), or −1 when nothing has played recently. */
  current() {
    const now = this.ctx.currentTime;
    let s = -1;
    for (const [t, i] of this.marks) if (t <= now) s = i;
    return s;
  }
}

const trigs: ModuleSpec = {
  def: {
    type: 'trigs', name: 'TRIGS', full: 'Drum trigger grid', hp: 26, color: moduleColor('trigs'), inTime: { unless: 'clk' },
    params: [
      tempoParam(40, 240, 110),
      param('swing', 'Swing', 0, 1, 0, { fmt: pct }),
      param('len', 'Length', 1, STEPS, STEPS, { step: 1, fmt: v => v + ' steps' }),
      runParam(),
      ...ROW_IDS.flatMap(r => STEP_IDS.map(s => toggle(cell(r, s), `Row ${r + 1} step ${s + 1}`, DEFAULT[r](s) ? 1 : 0))),
    ],
    inputs: [port('clk', 'Clock', 'gate'), port('rst', 'Reset', 'gate')],
    outputs: ROW_IDS.map(r => port(outOf(r), 'Row ' + (r + 1), 'gate')),
  },
  doc: {
    purpose: 'A drum machine grid: light cells to make a beat.',
    about: 'A drum machine’s pattern grid. Each of the four rows is one drum, each of the sixteen columns a sixteenth note: light a cell and that row’s output sends a trigger on that step. Patch the rows into KICK, SNARE and HAT and press Run for a beat. Light the cells you want, listen, change one, listen again.',
    params: {
      bpm: 'Tempo in beats per minute; each step is a sixteenth note. While the song plays, the grid keeps to the song’s tempo instead. Ignored while Clock is patched.',
      swing: 'Delays every second step, for a shuffling, less mechanical groove. Around 30–50% gives a classic swing. It has no effect while Clock is patched.',
      len: 'How many steps play before the pattern starts again. 12 gives a triplet feel; odd lengths make the beat drift against other loops.',
      run: 'Starts and stops the built-in tempo. While Clock is patched, the clock drives the grid instead and Run has no effect.' + RUN_LIGHT,
      ...Object.fromEntries(ROW_IDS.flatMap(r => STEP_IDS.map(s => [cell(r, s), `Row ${r + 1}, step ${s + 1}: lit cells send a trigger.`]))),
    },
    inputs: {
      clk: 'Each rising gate moves the grid one step. Patch CLOCK ×4 here to play in time with the rest of the rack; the built-in tempo then stops.',
      rst: 'A rising gate sends the grid back to its first step, so the next clock plays step 1. Patch CLOCK Reset here to start in sync.',
    },
    outputs: {
      o1: 'Trigger of row 1 on every lit step: a gate half a step long. In the starting pattern it is the kick: patch it into KICK Trig.',
      o2: 'Trigger of row 2; the snare in the starting pattern.',
      o3: 'Trigger of row 3; the closed hi-hat in the starting pattern.',
      o4: 'Trigger of row 4, empty at first: try an open hi-hat, a clap or a SAMPLER.',
    },
    usage: [
      'Patch Row 1 into KICK Trig, Row 2 into SNARE Trig and Row 3 into HAT Trig, and their outputs into a MIX and AUDIO.',
      'Press Run. Click cells to light or clear them, or drag across a row to paint several at once.',
      'Brighter columns mark the beats (steps 1, 5, 9 and 13); the light above the grid shows the playing step.',
    ],
    tips: [
      'Any gate input can follow a row: try a row into ADSR Gate to play a synth note in the rhythm, or into SAMPLER.',
      'Patch CLOCK ×4 into Clock and CLOCK Reset into Reset to keep the drums in time with a sequencer.',
      'Load the Drum grid beat preset for a ready-made kit.',
    ],
  },
  audio: TrigsAudio,
};

export default trigs;
