// The panel of SPECTRUM (modules/spectrum.ts).
import { useRef } from 'react';
import { LiveSpectrum } from '../analysis/liveSpectrum';
import { useAudio, usePanel } from '../context';
import { drawGrid, Grow, Ins, J, K, Knobs, Outs, PortRow, prepareCanvas, T } from '../controls';
import { useRaf } from '../hooks';
import { type SpectrumAudio, LONG, SHORT } from '../../modules/spectrum';
import { colors } from '../themes';

/** The panel of SPECTRUM. */
export default function SpectrumPanel() {
  const { mod, a } = usePanel(), audio = useAudio<SpectrumAudio>(), cv = useRef<HTMLCanvasElement>(null), live = useRef<LiveSpectrum | null>(null);
  useRaf(() => {
    const c = prepareCanvas(cv.current), m = audio();
    if (!c || !m) return;
    const { g, W, H } = c, { range, past } = mod.params, view = (live.current ??= new LiveSpectrum(LONG, SHORT, m.rate)), [long, short] = m.levels();
    view.take(long, short, m.time, range);
    if (past) view.drawPicture(g, W, H);
    else {
      drawGrid(g, W, H, 10, 4);
      view.drawLine(g, W, H, range, a.cableColor(mod.id, 'in', false) ?? colors().trace);
    }
  });
  return <>
    <canvas ref={cv} className="scope spectrum" />
    <Knobs><T p="past" /><K p="range" /></Knobs>
    <Grow />
    <PortRow><Ins><J p="in" /></Ins><Outs><J p="out" out /></Outs></PortRow>
  </>;
}
