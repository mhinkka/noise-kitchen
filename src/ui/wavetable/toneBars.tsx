// The overtones of the chosen frame as bars, to drag up and down or paint across. How high a bar is follows the ear: each line is 12 dB.
import { useRef, useState } from 'react';
import { clamp } from '../../core/params';
import { dbText } from '../../core/levels';
import { barOf, SOFTEST_DB, strengthOf, withoutAbove, withTones } from '../../core/waveEdits';
import { asTones, type Frame } from '../../core/waveFrame';
import type { WaveEdit } from './useWaveEdit';

/** How many bars there are. */
const BARS = 64;
const LINES = Array.from({ length: -SOFTEST_DB / 12 - 1 }, (_, i) => ((i + 1) * 12 * 100) / -SOFTEST_DB);

const levelText = (strength: number) => (strength > 0 ? `${dbText(strength)} dB` : 'silent');

/** The bars. */
export function ToneBars({ edit }: { edit: WaveEdit }) {
  const { frame, at } = edit, { tones } = asTones(frame), area = useRef<HTMLDivElement>(null);
  /** The overtone under the pointer or chosen with the keys, from 1. */
  const [over, setOver] = useState(1);
  const drag = useRef<{ was: Frame; set: Map<number, number>; last: [k: number, bar: number] } | null>(null), higher = tones.length - BARS;
  const place = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = area.current!.getBoundingClientRect();
    return [clamp(Math.floor(((e.clientX - r.left) / r.width) * BARS) + 1, 1, BARS), clamp(1 - (e.clientY - r.top) / r.height, 0, 1)];
  };
  const label = `Changed the overtones of frame ${at + 1}`;
  const paint = (e: { clientX: number; clientY: number }) => {
    const d = drag.current!, [k, bar] = place(e), [k0, bar0] = d.last, steps = Math.max(1, Math.abs(k - k0));
    for (let i = k === k0 ? 1 : 0; i <= steps; i++) d.set.set(k0 + Math.sign(k - k0) * i, strengthOf(bar0 + ((bar - bar0) * i) / steps));
    d.last = [k, bar];
    setOver(k);
    edit.setFrame(withTones(d.was, d.set));
  };
  const set = (k: number, strength: number, text: string) => edit.setFrame(withTones(frame, new Map([[k, strength]])), text);
  const drop = () => { drag.current = null; };
  const says = `${over === 1 ? 'Overtone 1, the note itself' : `Overtone ${over}, ${over} times the pitch`}: ${levelText(tones[over - 1] ?? 0)}`;
  return <>
    <div ref={area} className="wt-area wt-bars" tabIndex={0} role="application" aria-label={`Overtones of frame ${at + 1}. ${says}`}
      onPointerDown={e => {
        if (e.button !== 0 || !e.isPrimary) return;
        e.preventDefault();
        e.currentTarget.focus();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { was: frame, set: new Map(), last: place(e) };
        edit.begin(label);
        paint(e);
      }}
      onPointerMove={e => { if (drag.current) paint(e); else setOver(place(e)[0]); }}
      onPointerUp={drop} onPointerCancel={drop} onDoubleClick={() => set(over, 0, `Silenced overtone ${over} of frame ${at + 1}`)}
      onKeyDown={e => {
        const side = { ArrowLeft: -1, ArrowRight: 1 }[e.key], by = { ArrowUp: 1, ArrowDown: -1 }[e.key];
        if (e.altKey) return;
        if (side) { e.preventDefault(); setOver(clamp(over + side, 1, BARS)); }
        if (by) {
          e.preventDefault();
          if (!e.repeat) edit.begin(label);
          edit.setFrame(withTones(frame, new Map([[over, strengthOf(clamp(barOf(tones[over - 1] ?? 0) - by / SOFTEST_DB, 0, 1))]])));
        }
        if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); set(over, 0, `Silenced overtone ${over} of frame ${at + 1}`); }
      }}>
      <svg viewBox={`0 0 ${BARS} 100`} preserveAspectRatio="none" aria-hidden="true">
        {LINES.map(y => <line key={y} x1={0} x2={BARS} y1={y} y2={y} />)}
        <rect className="wt-over" x={over - 1} width={1} y={0} height={100} />
        {tones.slice(0, BARS).map((a, i) => { const h = barOf(a) * 100; return <rect key={i} className="wt-tone" x={i + 0.12} width={0.76} y={100 - h} height={h} />; })}
      </svg>
    </div>
    <p className="wt-say">
      <span>{says}{higher > 0 && `. ${higher} higher ones are not shown`}</span>
      {higher > 0 && <button onClick={() => edit.setFrame(withoutAbove(frame, BARS), `Left out the highest overtones of frame ${at + 1}`)}>Leave them out</button>}
    </p>
  </>;
}
