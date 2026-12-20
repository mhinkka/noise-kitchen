// CLOCK: master clock with multiplied and divided outputs, run and reset, and an external clock input.
import { useRef } from 'react';
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { SongFollower, type RunMode } from '../audio/songClock';
import { clamp, param, port, toggle } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { useAudio, usePanel } from '../ui/context';
import { Grow, Ins, J, Outs, T } from '../ui/controls';
import { useRaf } from '../ui/hooks';
import { TempoK } from '../ui/tempoKnob';
import { moduleColor } from '../core/moduleGroups';

/** Each clock output: port id, label, and ticks per beat. */
const RATIOS: [string, string, number][] = [
  ['x4', '×4', 4], ['x3', '×3', 3], ['x2', '×2', 2], ['x1', '×1', 1],
  ['d2', '÷2', 1 / 2], ['d3', '÷3', 1 / 3], ['d4', '÷4', 1 / 4], ['d8', '÷8', 1 / 8],
];
/** Pulses per beat of the internal grid: a multiple of every multiplier. */
const PPB = 12;
/** How far ahead of the audio clock gates are scheduled, in seconds. */
const LOOKAHEAD = 0.12;
/** Length of the Reset and Run triggers, in seconds. */
const PULSE = 0.001;

/** Clock audio: gates scheduled ahead on the audio clock. Public so the panel can show tempo and beat. */
export class ClockAudio extends AudioModule {
  /** Pulses since the start or last reset, on the 12-per-beat grid. */
  private n = 0;
  private next = 0;
  private running = false;
  /** What gives the beats while no external clock is patched. */
  private mode: RunMode = 'off';
  private readonly song: SongFollower;
  /** Flipped by each trigger on the Run input, which toggles the run state like the button. */
  private runFlip = false;
  /** External clock: time of its last rising edge, its measured period, and the last pulse of the current beat. */
  private lastEdge = -1;
  private period = 0;
  private beatEnd = 0;
  /** Start times of recent beats, for the beat light. */
  private beats: number[] = [];

  /** Creates the jacks. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    RATIOS.forEach(([p]) => this.gateOutput(p));
    this.gateOutput('reset');
    this.gateOutput('run');
    this.gateInput('ext', (on, t) => { if (on) this.extEdge(Math.max(t, this.ctx.currentTime)); });
    this.gateInput('reset', (on, t) => { if (on) this.reset(Math.max(t, this.ctx.currentTime)); });
    this.gateInput('run', (on, t) => { if (on) { this.runFlip = !this.runFlip; this.tick(Math.max(t, this.ctx.currentTime)); } });
    this.song = new SongFollower(() => host.song, id);
  }

  /** Whether the clock is running, after the button and the Run input. */
  isRunning() { return this.running; }

  /** The tempo in bpm: measured from the external clock while one is patched, the song's while it plays, otherwise the knob. */
  bpm() {
    if (this.external()) return this.period > 0 ? 60 / this.period : 0;
    return this.mode === 'song' ? this.song.bpm : this.params.bpm;
  }

  /** Whether an external clock is patched. */
  external() { return this.isPatched('ext'); }

  /** Whether a beat (×1) started within the last tenth of a second. */
  onBeat() {
    const now = this.ctx.currentTime;
    return this.beats.some(t => t <= now && now - t < 0.1);
  }

  /** Back to the first beat at once, as the Reset button and input do. */
  reset(t = this.ctx.currentTime) {
    t = Math.max(t, this.ctx.currentTime);
    this.n = 0;
    this.beatEnd = 0;
    this.next = t + 0.005;
    this.pulse('reset', t);
  }

  /** Follows the run state and schedules the internal clock within the lookahead window. */
  tick(now: number) {
    const on = (this.params.run >= 0.5) !== this.runFlip;
    // A patched clock wins over the song
    const mode = this.external() ? (on ? 'free' : 'off') : this.song.mode(on);
    const run = mode !== 'off', steps = mode === 'song' ? this.song.steps(PPB) : [];
    if (mode !== this.mode) {
      if (this.mode !== 'off') RATIOS.forEach(([p]) => this.dropGate(p, now));
      this.mode = mode;
      if (run !== this.running) this.pulse('run', now);
      this.running = run;
      if (run) { this.n = 0; this.beatEnd = 0; this.next = now + 0.02; this.pulse('reset', steps[0]?.t ?? this.next); }
    }
    if (!run) return;
    if (mode === 'song') {
      for (const s of steps) { this.n = s.n; this.fire(s.t, s.dur); }
      return;
    }
    if (this.external()) { this.schedule(now, this.period / PPB, this.beatEnd); return; }
    if (this.next < now) this.next = now + 0.01;
    this.schedule(now, 60 / clamp(this.params.bpm, 10, 1000) / PPB, Infinity);
  }

  /** Fires the pulses due before now + LOOKAHEAD, dur apart, stopping before pulse number `until`. */
  private schedule(now: number, dur: number, until: number) {
    if (!(dur > 0)) return;
    while (this.next < now + LOOKAHEAD && this.n < until) {
      this.fire(this.next, dur);
      this.n++;
      this.next += dur;
    }
  }

  /** Raises every output whose period starts at the current pulse, and lowers it half a period later. */
  private fire(t: number, dur: number) {
    for (const [p, , r] of RATIOS) {
      const every = PPB / r;
      if (this.n % every !== 0) continue;
      this.sendGate(p, true, t);
      this.sendGate(p, false, t + (every * dur) / 2);
      if (r === 1) { this.beats.push(t); if (this.beats.length > 4) this.beats.shift(); }
    }
  }

  /** A beat from the external clock: measures its period and starts the beat's twelve pulses. */
  private extEdge(t: number) {
    if (this.lastEdge >= 0 && t - this.lastEdge > 0.01) this.period = clamp(t - this.lastEdge, 0.02, 8);
    this.lastEdge = t;
    if (!this.running || this.period <= 0) return;
    // Every beat starts on the grid, so pulses the previous beat did not reach are skipped
    this.n = Math.ceil(this.n / PPB) * PPB;
    this.beatEnd = this.n + PPB;
    this.next = t;
    this.schedule(this.ctx.currentTime, this.period / PPB, this.beatEnd);
  }

  private pulse(port: string, t: number) {
    this.sendGate(port, true, t);
    this.sendGate(port, false, t + PULSE);
  }
}

function ClockPanel() {
  const { spec, a } = usePanel();
  const audio = useAudio<ClockAudio>();
  const screen = useRef<HTMLDivElement>(null);
  const beat = useRef<HTMLSpanElement>(null);
  const runLed = useRef<HTMLSpanElement>(null);
  useRaf(() => {
    const m = audio();
    if (!m) return;
    const b = m.bpm();
    if (screen.current) screen.current.textContent = m.external() ? (b ? `EXT ${b.toFixed(0)}` : 'EXT —') : `${b.toFixed(0)} BPM`;
    beat.current?.classList.toggle('lit', m.isRunning() && m.onBeat());
    runLed.current?.classList.toggle('lit', m.isRunning());
  });
  return <>
    <div className="clktop">
      <div className="ddlscreen clkscreen" ref={screen} />
      <span className="sled clkbeat" ref={beat} title="Beat" />
    </div>
    <div className="clkrow">
      <TempoK size="lg" clock="ext" />
      <div className="clkbtns">
        <div className="clkrun"><T p="run" className="sw run" labels={['Run', 'Run']} onToggle={() => a.engine.resume()} /><span className="sled" ref={runLed} title="Running" /></div>
        <button className="sw" data-tip-title="CLOCK Reset" data-tip={spec.doc.extra?.reset.text} onClick={() => { a.engine.resume(); audio()?.reset(); }}>Reset</button>
      </div>
    </div>
    <Grow />
    <Ins cols={3}><J p="ext" /><J p="reset" /><J p="run" /></Ins>
    <Outs cols={5}>
      {RATIOS.slice(0, 4).map(([p]) => <J key={p} p={p} out />)}<J p="reset" out />
      {RATIOS.slice(4).map(([p]) => <J key={p} p={p} out />)}<J p="run" out />
    </Outs>
  </>;
}

const clock: ModuleSpec = {
  def: {
    type: 'clock', name: 'CLOCK', full: 'Master clock', hp: 14, color: moduleColor('clock'),
    params: [param('bpm', 'Tempo', 30, 300, 120, { step: 1, fmt: v => v + ' bpm' }), toggle('run', 'Run')],
    inputs: [port('ext', 'Ext', 'gate'), port('reset', 'Reset', 'gate'), port('run', 'Run', 'gate')],
    outputs: [...RATIOS.map(([p, l]) => port(p, l, 'gate')), port('reset', 'Reset', 'gate'), port('run', 'Run', 'gate')],
  },
  doc: {
    purpose: 'One tempo for the whole rack: steady gates at multiples and divisions of the beat.',
    about: 'A master clock: one tempo for the whole rack, with gates at four multiples and four divisions of the beat. ×1 ticks once per beat (a quarter note); ×4 ticks in sixteenths, the step rate of SEQ-3x8, and ×3 in triplets; ÷2 to ÷8 tick every 2 to 8 beats, for bar-length events. Every output is a square gate, high for half its period, and all of them line up on the first beat after a start or reset. It can also follow an external clock at Ext, multiplying and dividing it the same way.',
    params: {
      bpm: 'Tempo in beats per minute: the rate of the ×1 output. While the song plays, the clock keeps to the song’s tempo and beat instead. Ignored while a clock is patched into Ext.',
      run: 'Starts and stops the clock. Starting always begins on the first beat, with a trigger at Reset out so other modules start together. The Run input toggles it too.',
    },
    inputs: {
      ext: 'External clock: each rising edge is one beat (×1). The clock measures the time between edges and spreads the multiplied outputs evenly within each beat. While patched, the Tempo knob is ignored.',
      reset: 'A trigger here goes back to the first beat at once and fires Reset out. While the clock keeps to the song, its place comes from the song, and this only fires Reset out.',
      run: 'A trigger here toggles the run state, like the Run button.',
    },
    outputs: {
      x4: 'Four gates per beat: sixteenth notes. Patch it into SEQ-3x8 Clk.',
      x3: 'Three gates per beat: eighth-note triplets, for polyrhythms against ×4 or ×2.',
      x2: 'Two gates per beat: eighth notes.',
      x1: 'One gate per beat: quarter notes, the tempo itself.',
      d2: 'One gate every 2 beats: half notes.',
      d3: 'One gate every 3 beats.',
      d4: 'One gate every 4 beats: once a bar in 4/4.',
      d8: 'One gate every 8 beats: once every two bars.',
      reset: 'A trigger at every start and reset. Patch it into SEQ-3x8 Reset so sequences start on step 1 with the clock.',
      run: 'A trigger whenever the run state changes. Patch it into SEQ-3x8 Run (with the sequencer stopped) so one button starts and stops both.',
    },
    usage: [
      'Patch ×4 into SEQ-3x8 Clk, Reset into its Reset and Run into its Run, then press Run on CLOCK only.',
      'Patch ×1 into an ADSR or a drum MACRO Trig for a four-on-the-floor kick, and ×2 or ×4 into a hi-hat.',
      'Patch ×4 and ×3 into two drum voices to hear four against three.',
    ],
    tips: [
      'Clock two sequencers from different outputs, ×4 and ×2, and one plays at half the speed of the other, always in step.',
      'Patch ×1 into DDL-2 Sync so its echoes follow the tempo.',
      'Use ÷4 or ÷8 to change something once a bar: clock a second SEQ-3x8 for chord changes, or S&H for a new random value.',
    ],
    extra: {
      reset: { label: 'Reset', text: 'Goes back to the first beat at once and fires Reset out.' },
    },
  },
  audio: ClockAudio,
  Panel: ClockPanel,
};

export default clock;
