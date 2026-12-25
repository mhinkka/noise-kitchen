// The panel of EQ (modules/eq.ts).
import { useEffect, useRef } from 'react';
import { eqBands, eqGain } from '../../core/eqCurve';
import { usePanel } from '../context';
import { drawGrid, Grow, Ins, J, K, Knobs, Outs, PortRow, prepareCanvas } from '../controls';
import { moduleColor } from '../../core/moduleGroups';
import { RANGE } from '../../modules/eq';
import { colors } from '../themes';

/** The frequencies at the ends of the drawn curve, in Hz. */
const LOW = 20, HIGH = 20000;

/** What the knobs do to each frequency, with a dot at each band. */
function Curve() {
  const { mod } = usePanel();
  const cv = useRef<HTMLCanvasElement>(null), { params } = mod;
  useEffect(() => {
    const d = prepareCanvas(cv.current);
    if (!d) return;
    const { g, W, H } = d, bands = eqBands(params);
    const x = (f: number) => W * Math.log(f / LOW) / Math.log(HIGH / LOW), y = (gain: number) => H / 2 - gain / (RANGE + 4) * H / 2;
    drawGrid(g, W, H, 6, 4);
    g.strokeStyle = moduleColor('eq');
    g.lineWidth = 1.6;
    g.beginPath();
    for (let i = 0; i <= W; i++) g.lineTo(i, y(eqGain(bands, LOW * (HIGH / LOW) ** (i / W))));
    g.stroke();
    g.fillStyle = colors().screenBright;
    for (const b of bands.slice(1)) { g.beginPath(); g.arc(x(b.freq), y(eqGain(bands, b.freq)), 2.4, 0, 2 * Math.PI); g.fill(); }
  }, [params]);
  return <canvas ref={cv} className="scope eqcurve" aria-label="How much each frequency is raised or lowered, from low to high" />;
}

/** The panel of EQ. */
export default function EqPanel() {
  return <>
    <Curve />
    <Knobs cols={4}>
      <K p="lg" /><K p="g1" /><K p="g2" /><K p="hg" />
      <K p="lf" size="sm" /><K p="f1" size="sm" /><K p="f2" size="sm" /><K p="hf" size="sm" />
      <K p="cut" size="sm" /><K p="q1" size="sm" /><K p="q2" size="sm" /><K p="level" size="sm" />
    </Knobs>
    <Grow />
    <PortRow><Ins><J p="l" /><J p="r" /></Ins><Outs><J p="outl" out /><J p="outr" out /></Outs></PortRow>
  </>;
}
