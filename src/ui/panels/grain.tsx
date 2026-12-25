// The panel of GRAIN (modules/grain.ts).
import { useRef } from 'react';
import { useAudio } from '../context';
import { drawGrid, Grow, Ins, J, K, Knobs, Outs, PortRow, prepareCanvas, T } from '../controls';
import { useRaf } from '../hooks';
import type { GrainAudio } from '../../modules/grain';
import { colors } from '../themes';

/**
 * The buffer display: time runs from the oldest sound (left) to the newest (right), and each live grain
 * is a dot at the place it is reading, brighter while it is loud. Frozen buffers turn the display blue.
 */
function GrainDisplay() {
  const audio = useAudio<GrainAudio>();
  const ref = useRef<HTMLCanvasElement>(null);
  useRaf(() => {
    const c = prepareCanvas(ref.current);
    if (!c) return;
    const { g, W, H } = c;
    drawGrid(g, W, H, 4, 1);
    const v = audio()?.view;
    if (!v) return;
    const col = v.frozen ? colors().screenBlue : colors().screenGreen;
    g.fillStyle = col;
    g.fillRect(W - 2, 0, 2, H); // the write head
    for (let i = 0; i < v.g.length; i += 2) {
      const x = (1 - v.g[i]) * W, loud = v.g[i + 1];
      const y = H * (0.15 + 0.7 * ((i * 0.618) % 1)); // spread the dots out so overlapping grains stay visible
      g.globalAlpha = 0.25 + 0.75 * loud;
      g.beginPath();
      g.arc(x, y, 2 + 3 * loud, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  });
  return <canvas ref={ref} className="scope grainview" aria-label="Grains in the buffer" />;
}

/** The panel of GRAIN. */
export default function GrainPanel() {
  const audio = useAudio<GrainAudio>();
  return <>
    <GrainDisplay />
    <Knobs cols={4}><K p="pos" /><K p="size" /><K p="density" /><K p="pitch" /></Knobs>
    <Knobs cols={4}><K p="spray" size="sm" /><K p="spread" size="sm" /><K p="mix" size="sm" />
      <div className="grainbtns"><T p="freeze" /><button className="tg" data-tip-title="Clear"
        data-tip="Empties the buffer at once: the grains fall silent until new sound comes in." onClick={() => audio()?.clear()}>Clear</button></div>
    </Knobs>
    <Grow />
    <PortRow>
      <Ins cols={4}><J p="l" /><J p="r" /><J p="pos" /><J p="pitch" /><J p="dens" /><J p="frz" /><J p="trig" /></Ins>
      <Outs cols={1}><J p="l" out /><J p="r" out /></Outs>
    </PortRow>
  </>;
}
