// The panel of SCOPE (modules/scope.ts).
import { useRef } from 'react';
import { usePanel, useAudio } from '../context';
import { drawGrid, Grow, Ins, J, K, Knobs, Outs, PortRow, prepareCanvas } from '../controls';
import { useRaf } from '../hooks';
import { type ScopeAudio, CHANNELS } from '../../modules/scope';
import { colors } from '../themes';

/** Trace colours for a channel whose cable colour is unknown. */
const COLORS = ['trace', 'traceB'] as const;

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

/** The panel of SCOPE. */
export default function ScopePanel() {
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
      g.strokeStyle = g.shadowColor = a.cableColor(mod.id, CHANNELS[ch], false) ?? colors()[COLORS[ch]];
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
