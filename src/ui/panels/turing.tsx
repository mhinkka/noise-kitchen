// The panel of TURING (modules/turing.ts).
import { useRef } from 'react';
import { clamp } from '../../core/params';
import { useAudio, usePanel } from '../context';
import { Grow, Ins, J, K, Knobs, Outs, PortRow } from '../controls';
import { useLatest, useRaf } from '../hooks';
import { type TuringAudio, BITS } from '../../modules/turing';

/** The register as a row of lights: bit 1 to 16, lit for 1, dim past Length. */
function Register() {
  const { mod } = usePanel();
  const audio = useAudio<TuringAudio>();
  const box = useRef<HTMLDivElement>(null);
  const modRef = useLatest(mod);
  useRaf(() => {
    const el = box.current, m = audio();
    if (!el || !m) return;
    const r = m.current(), n = clamp(Math.round(modRef.current.params.len), 2, BITS);
    [...el.children].forEach((c, i) => {
      const s = (c as HTMLElement).style, on = (r >> i) & 1;
      s.opacity = String(i >= n ? (on ? 0.25 : 0.08) : on ? 1 : 0.15);
      s.boxShadow = on && i < n ? '0 0 6px var(--caution)' : 'none';
    });
  });
  return (
    <div className="turreg" ref={box} aria-label="Shift register: newest step on the left">
      {Array.from({ length: BITS }, (_, i) => <span key={i} className="turbit" />)}
    </div>
  );
}

/** The panel of TURING. */
export default function TuringPanel() {
  return <>
    <Register />
    <Knobs cols={3}><K p="len" size="md" /><K p="change" size="md" /><K p="range" size="md" /></Knobs>
    <Grow />
    <PortRow><Ins cols={2}><J p="clk" /><J p="chg" /></Ins></PortRow>
    <PortRow><Outs cols={3}><J p="cv" out /><J p="gate" out /><J p="inv" out /></Outs></PortRow>
  </>;
}
