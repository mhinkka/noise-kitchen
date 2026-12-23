// The panel of COMP (modules/comp.ts).
import { useRef } from 'react';
import { useAudio } from '../context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../controls';
import { useRaf } from '../hooks';
import type { CompAudio } from '../../modules/comp';

/** A bar growing from the right with the gain reduction, 0–20 dB. */
function GrMeter() {
  const audio = useAudio<CompAudio>();
  const bar = useRef<HTMLSpanElement>(null);
  const txt = useRef<HTMLSpanElement>(null);
  useRaf(() => {
    const r = audio()?.reduction() ?? 0;
    if (bar.current) bar.current.style.width = Math.min(100, (r / 20) * 100) + '%';
    if (txt.current) txt.current.textContent = r >= 0.05 ? '−' + r.toFixed(1) + ' dB' : '0 dB';
  });
  return (
    <div className="grmeter" title="Gain reduction: how far the compressor is turning the sound down">
      <span className="grlabel">GR</span><div className="grtrack"><span ref={bar} /></div><span className="grval" ref={txt}>0 dB</span>
    </div>
  );
}

/** The panel of COMP. */
export default function CompPanel() {
  return <>
    <GrMeter />
    <Knobs cols={3}><K p="thresh" /><K p="ratio" /><K p="makeup" /></Knobs>
    <Knobs><K p="att" size="sm" /><K p="rel" size="sm" /></Knobs>
    <Grow />
    <PortRow><Ins><J p="l" /><J p="r" /></Ins><Outs><J p="outl" out /><J p="outr" out /></Outs></PortRow>
    <PortRow><Ins cols={1}><J p="sc" /></Ins><Outs cols={1}><J p="gr" out /></Outs></PortRow>
  </>;
}
