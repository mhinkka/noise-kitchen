// SCOPE: two-channel oscilloscope.
import { useRef } from 'react';
import { AudioHost, AudioModule } from '../audio/AudioModule';
import { param, port } from '../core/params';
import type { ModuleSpec } from '../core/types';
import { usePanel, useAudio } from '../ui/context';
import { drawGrid, Grow, Ins, J, K, Knobs, Outs, PortRow, prepareCanvas } from '../ui/controls';
import { useRaf } from '../ui/hooks';
import { moduleColor } from '../core/moduleGroups';

const CHANNELS = ['ch1', 'ch2'];
/** The through outputs, one per channel. */
const THRU = ['out1', 'out2'];
/** Trace colours for a channel whose cable colour is unknown. */
const COLORS = ['#ffd54a', '#43e0ff'];
/** Longest Time setting, in milliseconds. */
const MAX_MS = 1000;
/** Samples an analyser holds: the Web Audio maximum, about 0.7 s. */
const ANALYSER_SIZE = 32768;
/** Recorded history beyond the longest window, as a share of it, so the trigger has room to search. */
const TRIGGER_ROOM = 0.25;

/**
 * Oscilloscope audio. Each channel feeds an analyser; short windows are read from it directly, and
 * every frame also appends the newest samples to a longer ring buffer for windows the analyser
 * cannot hold. Public so its panel can read the traces.
 */
export class ScopeAudio extends AudioModule {
  private readonly analysers: AnalyserNode[];
  private readonly latest = new Float32Array(ANALYSER_SIZE);
  private readonly direct: Float32Array[];
  private readonly rings: Float32Array[];
  private readonly outs: Float32Array[];
  private write = 0; // next write position in the rings
  private lastTime = -1; // audio time of the last capture

  /** Creates both inputs, their analysers and history buffers. */
  constructor(host: AudioHost, id: string, params: Record<string, number>) {
    super(host, id, params);
    const ringLen = Math.ceil(this.ctx.sampleRate * (MAX_MS / 1000) * (1 + TRIGGER_ROOM));
    // Each input feeds its analyser and is passed on unchanged to the matching output
    this.analysers = CHANNELS.map((ch, i) => this.analyser(this.output(THRU[i], this.input(ch)), ANALYSER_SIZE));
    this.rings = CHANNELS.map(() => new Float32Array(ringLen));
    this.outs = CHANNELS.map(() => new Float32Array(ringLen));
    this.direct = CHANNELS.map(() => new Float32Array(ANALYSER_SIZE));
  }

  /**
   * The latest `length` samples of each patched channel (null if unpatched), aligned to a rising
   * zero crossing of channel 1 so a steady tone stands still on screen. Call it once per frame.
   */
  traces(length: number): (Float32Array | null)[] {
    this.capture();
    let bufs: Float32Array[];
    if (length * (1 + TRIGGER_ROOM) <= ANALYSER_SIZE) {
      // Short window: the analysers hold it, sample-exact
      this.analysers.forEach((an, i) => an.getFloatTimeDomainData(this.direct[i]));
      bufs = this.direct;
    } else {
      // Long window: the newest samples of each ring, oldest first
      const w = this.write;
      this.rings.forEach((r, i) => { this.outs[i].set(r.subarray(w)); this.outs[i].set(r.subarray(0, w), r.length - w); });
      bufs = this.outs;
    }
    const size = bufs[0].length, N = Math.min(length, Math.floor(size / (1 + TRIGGER_ROOM)));
    return this.align(bufs, size, N);
  }

  /** Windows of N samples ending near the newest sample, starting at a rising zero crossing of channel 1 if there is one. */
  private align(bufs: Float32Array[], size: number, N: number) {
    const b1 = bufs[0];
    let start = size - N - 1;
    for (let i = start; i > 0; i--) if (b1[i - 1] < 0 && b1[i] >= 0) { start = i; break; }
    return bufs.map((b, i) => (this.isPatched(CHANNELS[i]) ? b.subarray(start, start + N) : null));
  }

  /** Appends the samples rendered since the last call to each ring buffer. */
  private capture() {
    const now = this.ctx.currentTime;
    const fresh = this.lastTime < 0 ? ANALYSER_SIZE : Math.round((now - this.lastTime) * this.ctx.sampleRate);
    this.lastTime = now;
    const n = Math.min(fresh, ANALYSER_SIZE);
    if (n <= 0) return;
    const ringLen = this.rings[0].length;
    this.analysers.forEach((an, ch) => {
      an.getFloatTimeDomainData(this.latest);
      const src = this.latest.subarray(ANALYSER_SIZE - n), ring = this.rings[ch];
      const first = Math.min(n, ringLen - this.write);
      ring.set(src.subarray(0, first), this.write);
      ring.set(src.subarray(first), 0);
    });
    this.write = (this.write + n) % ringLen;
  }
}

/** Draws a trace: a line when there are few samples per pixel, min–max columns when there are many. */
function trace(g: CanvasRenderingContext2D, b: Float32Array, W: number, H: number, scale: number) {
  const N = b.length, y = (v: number) => H / 2 - (v / scale) * (H / 2);
  g.beginPath();
  if (N <= W * 2) {
    for (let i = 0; i < N; i++) { const x = (i / N) * W; if (i) g.lineTo(x, y(b[i])); else g.moveTo(x, y(b[i])); }
  } else {
    for (let x = 0; x < W; x++) {
      let mn = Infinity, mx = -Infinity;
      for (let i = Math.floor((x / W) * N), e = Math.floor(((x + 1) / W) * N); i < e; i++) { const v = b[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
      if (x) g.lineTo(x, y(mx)); else g.moveTo(x, y(mx));
      g.lineTo(x, y(mn));
    }
  }
  g.stroke();
}

function ScopePanel() {
  const { mod, a } = usePanel();
  const audio = useAudio<ScopeAudio>();
  const cv = useRef<HTMLCanvasElement>(null);
  useRaf(() => {
    const c = prepareCanvas(cv.current), m = audio();
    if (!c || !m) return;
    const { g, W, H } = c;
    drawGrid(g, W, H, 8, 6);
    const sc = mod.params.scale;
    m.traces(Math.round((mod.params.time / 1000) * a.engine.ctx.sampleRate)).forEach((b, ch) => {
      if (!b) return;
      // Each trace takes the colour of the cable feeding its channel, so it is easy to tell apart
      g.strokeStyle = g.shadowColor = a.cableColor(mod.id, CHANNELS[ch], false) ?? COLORS[ch];
      g.lineWidth = 1.6;
      g.shadowBlur = 6;
      trace(g, b, W, H, sc);
      g.shadowBlur = 0;
    });
  });
  return <>
    <canvas ref={cv} className="scope" />
    <Knobs><K p="time" /><K p="scale" /></Knobs>
    <Grow />
    <PortRow><Ins><J p="ch1" /><J p="ch2" /></Ins><Outs><J p="out1" out /><J p="out2" out /></Outs></PortRow>
  </>;
}

const scope: ModuleSpec = {
  def: {
    type: 'scope', name: 'SCOPE', full: 'Oscilloscope', hp: 14, color: moduleColor('scope'),
    params: [
      param('time', 'Time', 2, MAX_MS, 20, { exp: true, fmt: v => (v >= 999.5 ? '1 s' : v.toFixed(v < 10 ? 1 : 0) + ' ms') }),
      param('scale', 'Scale', 1, 20, 10, { exp: true, fmt: v => '±' + v.toFixed(1) + ' V' }),
    ],
    inputs: [port('ch1', 'Ch 1'), port('ch2', 'Ch 2')],
    outputs: [port('out1', 'Out 1'), port('out2', 'Out 2')],
  },
  doc: {
    purpose: 'Shows signals as waves, so you can see what a cable carries.',
    about: 'An oscilloscope. It draws the waveform of up to two signals so you can see what you hear: the shape of an oscillator, the sweep of an envelope or the effect of a filter.',
    params: {
      time: 'How much time the screen shows, from 2 ms to 1 s. Short settings show waveforms; long ones show envelopes, LFOs and whole notes.',
      scale: 'Vertical range: the voltage at the top and bottom edges of the screen.',
    },
    inputs: {
      ch1: 'Channel 1, drawn in the colour of its cable. The display triggers on it, so a steady tone stands still.',
      ch2: 'Channel 2, drawn in the colour of its cable.',
    },
    outputs: {
      out1: 'Channel 1 passed through unchanged, so the scope can sit in the middle of a patch.',
      out2: 'Channel 2 passed through unchanged.',
    },
    usage: [
      'Patch any output into Ch 1, for example VCA Out, and play a note.',
      'Patch ADSR Env into Ch 2 and set Time to its longest to watch the envelope.',
    ],
    tips: [
      'Watching only: the scope never changes the sound, so it can tap any output.',
      'To watch a signal on its way somewhere, patch it into Ch 1 and continue from Out 1, instead of adding a second cable at the source.',
    ],
  },
  audio: ScopeAudio,
  Panel: ScopePanel,
};

export default scope;
