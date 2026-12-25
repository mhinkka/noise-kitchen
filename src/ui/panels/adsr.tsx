// The panel of ADSR (modules/adsr.ts).
import { useRef } from 'react';
import { OVERSHOOT, PEAK } from '../../audio/adsrCurve';
import { usePanel, useVoices } from '../context';
import { drawGrid, Grow, Ins, J, K, Knobs, LabeledLed, Outs, PortRow, prepareCanvas } from '../controls';
import { useRaf } from '../hooks';
import type { AdsrAudio } from '../../modules/adsr';
import { colors } from '../themes';
import { faded } from '../../core/themes';


/**
 * Lays out the envelope the knobs describe on a time axis: attack, decay, a sustain plateau that
 * stands for the held key, then release. Returns the x position (0–1) of each stage boundary
 * and a function giving the level (0–1) at any x, shaped like the generated curve.
 */
function envelopeShape(A: number, D: number, S: number, R: number) {
  const hold = Math.max(0.2, 0.25 * (A + D + R)); // width of the plateau, in seconds
  const total = A + D + hold + R;
  const tc = A / Math.log(OVERSHOOT / (OVERSHOOT - PEAK)); // the attack's time constant, as in AdsrAudio
  const held = (t: number) => (t < A ? (OVERSHOOT - OVERSHOOT * Math.exp(-t / tc)) / PEAK : S + (1 - S) * Math.exp(-((t - A) * 3) / D));
  const vOff = held(A + D + hold);
  const level = (x: number) => {
    const t = x * total;
    return t < A + D + hold ? held(t) : vOff * Math.exp(-((t - A - D - hold) * 3) / R);
  };
  return { total, held: (A + D) / total, plateau: hold / total, level };
}

/** The envelope screen: the shape set by the knobs, and a dot riding it for every note that sounds. */
function EnvelopeView() {
  const { mod } = usePanel();
  const voices = useVoices<AdsrAudio>();
  const cv = useRef<HTMLCanvasElement>(null);
  useRaf(() => {
    const c = prepareCanvas(cv.current);
    if (!c) return;
    const { g, W, H } = c, P = mod.params, pad = 4;
    drawGrid(g, W, H, 8, 4);
    const A = Math.max(P.a, 0.001), D = Math.max(P.d, 0.001), R = Math.max(P.r, 0.001);
    const env = envelopeShape(A, D, P.s, R);
    const y = (v: number) => H - pad - v * (H - 2 * pad);
    // The shape
    g.strokeStyle = g.shadowColor = colors().trace;
    g.lineWidth = 1.6;
    g.shadowBlur = 6;
    g.beginPath();
    for (let x = 0; x <= W; x++) { const v = env.level(x / W); if (x) g.lineTo(x, y(v)); else g.moveTo(x, y(v)); }
    g.stroke();
    g.shadowBlur = 0;
    // Where the key is let go
    g.strokeStyle = faded(colors().trace, .33);
    g.setLineDash([3, 3]);
    g.beginPath(); g.moveTo((env.held + env.plateau) * W, 0); g.lineTo((env.held + env.plateau) * W, H); g.stroke();
    g.setLineDash([]);
    // Each voice's place: the x of its stage, at the level it is actually putting out
    g.fillStyle = colors().screenBright;
    g.shadowColor = colors().trace;
    g.shadowBlur = 8;
    for (const m of voices()) {
      const pos = m.position();
      if (!pos) continue;
      const x = pos.stage === 'held'
        ? Math.min(pos.t / env.total, env.held + env.plateau * (1 - Math.exp(-Math.max(0, pos.t - A - D))))
        : env.held + env.plateau + Math.min(pos.t / env.total, 1 - env.held - env.plateau);
      g.beginPath(); g.arc(x * W, y(m.level()), 3, 0, Math.PI * 2); g.fill();
    }
    g.shadowBlur = 0;
  });
  return <canvas ref={cv} className="scope env" aria-label="Envelope shape" />;
}

/** The panel of ADSR. */
export default function AdsrPanel() {
  const voices = useVoices<AdsrAudio>();
  return <>
    <EnvelopeView />
    <Knobs><K p="a" /><K p="d" /><K p="s" /><K p="r" /></Knobs>
    <Grow />
    <Ins cols={4}><J p="acv" /><J p="dcv" /><J p="scv" /><J p="rcv" /></Ins>
    <PortRow><Ins cols={1}><J p="gate" /></Ins><LabeledLed label="Level" get={() => Math.max(0, ...voices().map(v => v.level()))} /><Outs cols={1}><J p="env" out /></Outs></PortRow>
  </>;
}
