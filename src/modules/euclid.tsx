// EUCLID: three Euclidean trigger sequencers. Each spreads its Hits as evenly as it can over its Length steps.
import { useRef } from 'react';
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { SongFollower, type RunMode } from '../audio/songClock';
import { clamp, param, port, toggle, wrap } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { useAudio, usePanel } from '../ui/context';
import { Grow, Ins, J, K, Outs, prepareCanvas, T } from '../ui/controls';
import { useLatest, useRaf } from '../ui/hooks';
import { TempoK } from '../ui/tempoKnob';
import { moduleColor } from '../core/moduleGroups';

const CHANNELS = [1, 2, 3] as const;
type Ch = typeof CHANNELS[number];
/** Most steps a pattern can have. */
const MAX = 16;
/** How far ahead of the audio clock gates are scheduled, in seconds. */
const LOOKAHEAD = 0.12;
/** Ring colours, outer to inner. */
const COLORS = ['#ff6b5a', '#ffd23f', '#5ad1ff'];

/** Whether step i of a pattern of n steps with k hits, rotated r steps later, is a hit. */
export function isHit(i: number, n: number, k: number, r: number) {
  if (n < 1 || k < 1) return false;
  const j = (((i - r) % n) + n) % n;
  return (j * Math.min(k, n)) % n < Math.min(k, n);
}

/** Euclidean sequencer audio: gates scheduled ahead on the audio clock. Public so the panel can show the steps. */
export class EuclidAudio extends AudioModule {
  private readonly step = [0, 0, 0];
  /** True after a start or reset: the next clock plays step 1 instead of advancing. */
  private fresh = true;
  private next = 0;
  /** What runs the patterns while no clock is patched. */
  private mode: RunMode = 'off';
  private readonly song: SongFollower;
  /** Recent step changes as [time, steps], for the display. */
  private marks: [number, number[]][] = [];

  /** Creates the jacks. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    CHANNELS.forEach(c => this.gateOutput('out' + c));
    this.gateInput('clk', (on, t) => this.externalClock(on, Math.max(t, this.ctx.currentTime)));
    this.gateInput('reset', (on, t) => { if (on) this.reset(Math.max(t, this.ctx.currentTime)); });
    this.song = new SongFollower(() => host.song, id);
  }

  /** Steps in channel c's pattern, and its hits and rotation. */
  pattern(c: Ch) {
    const n = clamp(Math.round(this.params['len' + c]), 1, MAX);
    return { n, k: clamp(Math.round(this.params['hits' + c]), 0, n), r: Math.round(this.params['rot' + c]) % n };
  }

  /** The step each channel is on now, or null before the first clock. */
  current(): number[] | null {
    const now = this.ctx.currentTime;
    let s: number[] | null = null;
    for (const [t, st] of this.marks) if (t <= now) s = st;
    return s;
  }

  /** Whether the internal clock is running. */
  isRunning() { return this.mode !== 'off'; }

  /** Back to step 1 on the next clock. */
  reset(t = this.ctx.currentTime) {
    this.fresh = true;
    this.song.reset();
    this.next = Math.max(t, this.ctx.currentTime) + 0.005;
  }

  /** Runs the patterns, a sixteenth note per step, in time with the song or at its own tempo, unless a clock is patched. */
  tick(now: number) {
    const mode = this.song.mode(this.params.run >= 0.5 && !this.isPatched('clk'));
    if (mode !== this.mode) {
      if (this.mode !== 'off') CHANNELS.forEach(c => this.sendGate('out' + c, false, now));
      this.mode = mode;
      this.fresh = true;
      this.next = now + 0.02;
    }
    if (mode === 'song') for (const s of this.song.steps(4)) this.advance(s.t, s.dur / 2, s.n);
    if (mode !== 'free') return;
    if (this.next < now) this.next = now + 0.01;
    const dur = 60 / clamp(this.params.bpm, 10, 1000) / 4;
    while (this.next < now + LOOKAHEAD) {
      this.advance(this.next, dur / 2);
      this.next += dur;
    }
  }

  /** A clock at time t: every channel moves on a step and fires if it lands on a hit, for len seconds (or until the clock falls). at: the step to move to, counted from the start, instead of the next. */
  private advance(t: number, len?: number, at?: number) {
    const steps = CHANNELS.map((c, i) => {
      const { n, k, r } = this.pattern(c);
      const s = at !== undefined ? wrap(at, n) : this.fresh ? 0 : (this.step[i] + 1) % n;
      this.step[i] = s;
      if (isHit(s, n, k, r)) {
        this.sendGate('out' + c, true, t);
        if (len !== undefined) this.sendGate('out' + c, false, t + len);
      }
      return s;
    });
    this.fresh = false;
    this.marks.push([t, steps]);
    if (this.marks.length > 8) this.marks.shift();
  }

  private externalClock(on: boolean, t: number) {
    if (on) this.advance(t);
    else CHANNELS.forEach(c => this.sendGate('out' + c, false, t));
  }
}

/** Three rings, outer to inner, with a dot per step: hits filled, the current step ringed. */
function Rings() {
  const { mod } = usePanel();
  const audio = useAudio<EuclidAudio>();
  const cv = useRef<HTMLCanvasElement>(null);
  const modRef = useLatest(mod);
  useRaf(() => {
    const d = prepareCanvas(cv.current);
    if (!d) return;
    const { g, W, H } = d, m = audio(), cur = m?.current() ?? null, P = modRef.current.params;
    g.fillStyle = '#0b1210';
    g.fillRect(0, 0, W, H);
    CHANNELS.forEach((c, i) => {
      const n = clamp(Math.round(P['len' + c]), 1, MAX), k = clamp(Math.round(P['hits' + c]), 0, n), r = Math.round(P['rot' + c]) % n;
      const R = (Math.min(W, H) / 2 - 7) * (1 - i * 0.3), dot = 3.2 - i * 0.4;
      for (let s = 0; s < n; s++) {
        const a = -Math.PI / 2 + (s / n) * 2 * Math.PI, x = W / 2 + R * Math.cos(a), y = H / 2 + R * Math.sin(a);
        const hit = isHit(s, n, k, r), here = cur?.[i] === s;
        g.beginPath();
        g.arc(x, y, here ? dot + 1.6 : dot, 0, 2 * Math.PI);
        g.fillStyle = hit ? COLORS[i] : '#24302c';
        g.globalAlpha = hit && !here ? 0.55 : 1;
        g.fill();
        if (here) { g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.stroke(); }
        g.globalAlpha = 1;
      }
    });
  });
  return <canvas ref={cv} className="eucring" aria-label="Patterns: one ring per channel, outer ring channel 1" />;
}

function EuclidPanel() {
  return <>
    <div className="euctop">
      <Rings />
      <div className="eucclk"><TempoK size="sm" clock="clk" /><T p="run" className="tg" /><Ins><J p="clk" /><J p="reset" /></Ins></div>
    </div>
    <Grow />
    {CHANNELS.map(c => (
      <div key={c} className="eucch">
        <span className="utiln" style={{ color: COLORS[c - 1] }}>{c}</span>
        <K p={'len' + c} size="sm" /><K p={'hits' + c} size="sm" /><K p={'rot' + c} size="sm" />
        <Outs cols={1}><J p={'out' + c} out /></Outs>
      </div>
    ))}
  </>;
}

const DEFAULTS: Record<Ch, [number, number, number]> = { 1: [16, 4, 0], 2: [16, 2, 4], 3: [8, 5, 0] };
const steps = (v: number) => String(Math.round(v));

const euclid: ModuleSpec = {
  def: {
    type: 'euclid', name: 'EUCLID', full: 'Euclidean rhythms', hp: 15, color: moduleColor('euclid'),
    params: [
      param('bpm', 'Tempo', 40, 240, 120, { step: 1, fmt: v => v + ' bpm' }),
      toggle('run', 'Run'),
      ...CHANNELS.flatMap(c => [
        param('len' + c, `Length ${c}`, 1, MAX, DEFAULTS[c][0], { step: 1, fmt: steps }),
        param('hits' + c, `Hits ${c}`, 0, MAX, DEFAULTS[c][1], { step: 1, fmt: steps }),
        param('rot' + c, `Rotate ${c}`, 0, MAX - 1, DEFAULTS[c][2], { step: 1, fmt: steps }),
      ]),
    ],
    inputs: [port('clk', 'Clk', 'gate'), port('reset', 'Reset', 'gate')],
    outputs: CHANNELS.map(c => port('out' + c, 'Out ' + c, 'gate')),
  },
  doc: {
    purpose: 'Three rhythm generators that spread hits evenly across a bar.',
    about: 'Three Euclidean rhythm generators. Instead of switching steps on one by one, you say how many steps a pattern has (Length) and how many of them should play (Hits), and the hits are spread as evenly as possible. 4 hits in 16 steps is a four-on-the-floor kick, 3 in 8 is the Cuban tresillo, 5 in 8 the cinquillo, and many traditional rhythms from around the world appear the same way. Rotate shifts the pattern later. The rings show each pattern, outer ring channel 1, with the current step circled. With different lengths, the channels drift against each other and only line up again after many bars.',
    params: {
      bpm: 'Tempo of the internal clock, which steps once per sixteenth note. While the song plays, the patterns keep to the song’s tempo instead. Ignored while Clk is patched.',
      run: 'Starts and stops the internal clock. With Clk patched, the external clock drives it instead.',
      len1: 'Channel 1 length: the number of steps before the pattern repeats (1–16).',
      hits1: 'Channel 1 hits: how many of those steps play. They are spread as evenly as possible.',
      rot1: 'Channel 1 rotate: shifts the pattern this many steps later.',
      len2: 'Channel 2 length.',
      hits2: 'Channel 2 hits.',
      rot2: 'Channel 2 rotate.',
      len3: 'Channel 3 length.',
      hits3: 'Channel 3 hits.',
      rot3: 'Channel 3 rotate.',
    },
    inputs: {
      clk: 'External clock: each rising edge moves every channel on one step. Patch a CLOCK output here to sync with other sequencers.',
      reset: 'Back to step 1 on the next clock. Patch CLOCK Reset here so the patterns start together.',
    },
    outputs: {
      out1: 'Channel 1 gate on each hit: half a step long on the internal clock, or as long as the external clock pulse.',
      out2: 'Channel 2 gate on each hit.',
      out3: 'Channel 3 gate on each hit.',
    },
    usage: [
      'Drums: patch Out 1 into a kick, Out 2 into a snare and Out 3 into a hi-hat (MACRO has all three), and press Run.',
      'Try Hits 3 and Length 8 on one channel and Hits 4, Length 16 on another: a classic syncopated groove.',
      'Polyrhythm: give channels different lengths, such as 16, 12 and 7, and let them drift.',
    ],
    tips: [
      'Turn Rotate on the snare channel to move its hits off the kicks.',
      'Patch an output into the Clk input of SEQ-3x8: the melody then moves on only on the hits.',
    ],
  },
  audio: EuclidAudio,
  Panel: EuclidPanel,
};

export default euclid;
