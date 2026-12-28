// The panel of EUCLID (modules/euclid.ts).
import { useRef } from 'react';
import { clamp } from '../../core/params';
import { useAudio, usePanel } from '../context';
import { Grow, Ins, J, K, Outs, prepareCanvas } from '../controls';
import { useLatest, useRaf } from '../hooks';
import { RunT } from '../runButton';
import { TempoK } from '../tempoKnob';
import { type EuclidAudio, CHANNELS, MAX, isHit } from '../../modules/euclid';
import { colors } from '../themes';
import { cssName } from '../../core/themes';

/** Ring colours, outer to inner. */
const COLORS = ['traceC', 'trace', 'traceB'] as const;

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
    g.fillStyle = colors().screen;
    g.fillRect(0, 0, W, H);
    CHANNELS.forEach((c, i) => {
      const n = clamp(Math.round(P['len' + c]), 1, MAX), k = clamp(Math.round(P['hits' + c]), 0, n), r = Math.round(P['rot' + c]) % n;
      const R = (Math.min(W, H) / 2 - 7) * (1 - i * 0.3), dot = 3.2 - i * 0.4;
      for (let s = 0; s < n; s++) {
        const a = -Math.PI / 2 + (s / n) * 2 * Math.PI, x = W / 2 + R * Math.cos(a), y = H / 2 + R * Math.sin(a);
        const hit = isHit(s, n, k, r), here = cur?.[i] === s;
        g.beginPath();
        g.arc(x, y, here ? dot + 1.6 : dot, 0, 2 * Math.PI);
        g.fillStyle = hit ? colors()[COLORS[i]] : colors().screenGrid;
        g.globalAlpha = hit && !here ? 0.55 : 1;
        g.fill();
        if (here) { g.strokeStyle = colors().screenBright; g.lineWidth = 1.2; g.stroke(); }
        g.globalAlpha = 1;
      }
    });
  });
  return <canvas ref={cv} className="eucring" aria-label="Patterns: one ring per channel, outer ring channel 1" />;
}

/** The panel of EUCLID. */
export default function EuclidPanel() {
  return <>
    <div className="euctop">
      <Rings />
      <div className="eucclk"><TempoK size="sm" clock="clk" /><RunT /><Ins><J p="clk" /><J p="reset" /></Ins></div>
    </div>
    <Grow />
    {CHANNELS.map(c => (
      <div key={c} className="eucch">
        <span className="utiln" style={{ color: `var(${cssName(COLORS[c - 1])})` }}>{c}</span>
        <K p={'len' + c} size="sm" /><K p={'hits' + c} size="sm" /><K p={'rot' + c} size="sm" />
        <Outs cols={1}><J p={'out' + c} out /></Outs>
      </div>
    ))}
  </>;
}
