// TRIGS: drum trigger grid. Four rows of sixteen steps, one gate output per row.
import { useRef } from 'react';
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { param, pct, port, toggle } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { useAudio, usePanel } from '../ui/context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow, T } from '../ui/controls';
import { useRaf } from '../ui/hooks';
import { moduleColor } from '../core/moduleGroups';

const ROWS = 4, STEPS = 16;
const ROW_IDS = Array.from({ length: ROWS }, (_, r) => r);
const STEP_IDS = Array.from({ length: STEPS }, (_, s) => s);
/** The parameter holding one cell of the grid. */
const cell = (r: number, s: number) => `c${r}_${s}`;
/** The output jack of a row. */
const outOf = (r: number) => 'o' + (r + 1);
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
  /** Internal clock: whether it is running, and when the next step is due. */
  private running = false;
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
    this.gateInput('clk', (on, t) => {
      if (!on) return;
      if (this.lastClock >= 0 && t > this.lastClock) this.clockGap = Math.min(2, t - this.lastClock);
      this.lastClock = t;
      this.advance(t, this.clockGap / 2);
    });
    this.gateInput('rst', on => { if (on) this.pos = -1; });
  }

  /** Schedules internal-clock steps that fall in the lookahead window; does nothing while Clock is patched. */
  tick(now: number) {
    const P = this.params;
    if (this.isPatched('clk') || P.run < 0.5) { if (this.running) this.stop(); return; }
    if (!this.running) { this.running = true; this.pos = -1; this.next = now + 0.05; }
    if (this.next < now) this.next = now + 0.01;
    const dur = 60 / P.bpm / 4; // sixteenth notes
    while (this.next < now + LOOKAHEAD) {
      // Swing delays every second sixteenth by up to a third of a step
      const odd = (this.pos + 1) % 2 === 1;
      this.advance(this.next + (odd ? P.swing * dur / 3 : 0), dur / 2);
      this.next += dur;
    }
  }

  /** Moves to the next step at time t and fires the rows lit there, with gates `gate` seconds long. */
  private advance(t: number, gate: number) {
    const len = Math.max(1, Math.round(this.params.len));
    this.pos = (this.pos + 1) % len;
    this.marks.push([t, this.pos]);
    if (this.marks.length > 2 * STEPS) this.marks.shift();
    for (const r of ROW_IDS) {
      if (this.params[cell(r, this.pos)] < 0.5) continue;
      this.sendGate(outOf(r), true, t);
      this.sendGate(outOf(r), false, t + gate);
    }
  }

  /** Stops the internal clock and closes every gate. */
  private stop() {
    this.running = false;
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

/** The grid: click a cell to light or clear it, or drag across cells to paint several. */
function Grid() {
  const { mod, a } = usePanel();
  const audio = useAudio<TrigsAudio>();
  const cols = useRef<(HTMLDivElement | null)[]>([]);
  /** While painting: the value being painted. */
  const paint = useRef<number | null>(null);
  useRaf(() => {
    const cur = audio()?.current() ?? -1;
    cols.current.forEach((c, i) => c?.classList.toggle('lit', i === cur));
  });
  const len = Math.round(mod.params.len);
  const set = (r: number, s: number, v: number) => { if ((mod.params[cell(r, s)] >= 0.5 ? 1 : 0) !== v) a.setParam(mod.id, cell(r, s), v); };
  const stop = () => { paint.current = null; };
  return (
    <div className="trgrid" role="grid" aria-label="Trigger grid" onPointerUp={stop} onPointerLeave={stop}>
      <div className="trlights" aria-hidden="true">
        {STEP_IDS.map(s => <div key={s} ref={el => { cols.current[s] = el; }} className={s >= len ? 'off' : undefined} />)}
      </div>
      {ROW_IDS.map(r => (
        <div key={r} className="trrow" role="row">
          <span className="trname">{r + 1}</span>
          <div className="trcells">
            {STEP_IDS.map(s => {
              const on = mod.params[cell(r, s)] >= 0.5;
              return (
                <button key={s} role="gridcell" aria-pressed={on} aria-label={`Row ${r + 1}, step ${s + 1}`}
                  className={'trc' + (on ? ' on' : '') + (s % 4 === 0 ? ' beat' : '') + (s >= len ? ' past' : '')}
                  onPointerDown={e => {
                    if (e.button !== 0) return;
                    (e.target as HTMLElement).releasePointerCapture?.(e.pointerId); // let the drag reach other cells
                    a.begin();
                    paint.current = on ? 0 : 1;
                    set(r, s, paint.current);
                  }}
                  onPointerEnter={() => { if (paint.current !== null) set(r, s, paint.current); }}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); a.begin(); set(r, s, on ? 0 : 1); } }} />
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function TrigsPanel() {
  const { a } = usePanel();
  return <>
    <Knobs cols={4}>
      <K p="bpm" size="sm" />
      <K p="swing" size="sm" />
      <K p="len" size="sm" />
      <T p="run" className="sw run" labels={['Run', 'Stop']} onToggle={() => a.engine.resume()} />
    </Knobs>
    <Grid />
    <Grow />
    <PortRow>
      <Ins cols={2}><J p="clk" /><J p="rst" /></Ins>
      <Outs cols={4}>{ROW_IDS.map(r => <J key={r} p={outOf(r)} out />)}</Outs>
    </PortRow>
  </>;
}

const trigs: ModuleSpec = {
  def: {
    type: 'trigs', name: 'TRIGS', full: 'Drum trigger grid', hp: 26, color: moduleColor('trigs'),
    params: [
      param('bpm', 'Tempo', 40, 240, 110, { step: 1, fmt: v => v + ' bpm' }),
      param('swing', 'Swing', 0, 1, 0, { fmt: pct }),
      param('len', 'Length', 1, STEPS, STEPS, { step: 1, fmt: v => v + ' steps' }),
      toggle('run', 'Run'),
      ...ROW_IDS.flatMap(r => STEP_IDS.map(s => toggle(cell(r, s), `Row ${r + 1} step ${s + 1}`, DEFAULT[r](s) ? 1 : 0))),
    ],
    inputs: [port('clk', 'Clock', 'gate'), port('rst', 'Reset', 'gate')],
    outputs: ROW_IDS.map(r => port(outOf(r), 'Row ' + (r + 1), 'gate')),
  },
  doc: {
    purpose: 'A drum machine grid: light cells to make a beat.',
    about: 'A drum machine’s pattern grid. Each of the four rows is one drum, each of the sixteen columns a sixteenth note: light a cell and that row’s output sends a trigger on that step. Patch the rows into KICK, SNARE and HAT and press Run for a beat. Light the cells you want, listen, change one, listen again.',
    params: {
      bpm: 'Tempo in beats per minute; each step is a sixteenth note. Ignored while Clock is patched.',
      swing: 'Delays every second step, for a shuffling, less mechanical groove. Around 30–50% gives a classic swing. Only for the built-in tempo.',
      len: 'How many steps play before the pattern starts again. 12 gives a triplet feel; odd lengths make the beat drift against other loops.',
      run: 'Starts and stops the built-in tempo. While Clock is patched, the clock drives the grid instead and Run has no effect.',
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
  Panel: TrigsPanel,
};

export default trigs;
