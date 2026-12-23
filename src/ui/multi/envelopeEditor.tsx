// The envelope of MULTI's volume or pan: a line with points to drag. A held note waits at one of them, and a part may repeat.
import { useRef, useState } from 'react';
import { addPoint, envelopeEnd, envelopeValue, MAX_POINTS, movePoint, plainEnvelope, removePoint, type Envelope } from '../../core/envelope';
import { clamp, sec } from '../../core/params';
import { usePanel } from '../context';
import { EnvelopeDots } from './envelopeDots';

/** The size of the drawing, in units of its own. */
const W = 460, H = 128, PAD = 9;

/** Which envelope it is: the lowest value, what a new one holds and ends at, how a value is written, and its name in undo steps. */
export interface EnvelopeKind { name: string; low: number; hold: number; end: number; say(v: number): string }

/** The editor. places: where the notes that sound are in it, in seconds from its start. onChange: with a label for a step of its own; without one the change belongs to the step onBegin made. */
export function EnvelopeEditor({ env, kind, places, onBegin, onChange }: { env?: Envelope; kind: EnvelopeKind; places(): readonly number[]; onBegin(label: string): void; onChange(e: Envelope | undefined, label?: string): void }) {
  const { spec: { doc, def } } = usePanel(), X = doc.extra!;
  const svg = useRef<SVGSVGElement>(null), [chosen, setChosen] = useState(0), drag = useRef<{ i: number; span: number } | null>(null);
  /** How many seconds the picture shows. It stays while a point is dragged. */
  const [dragSpan, setDragSpan] = useState<number | null>(null);
  const name = kind.name.toLowerCase();
  if (!env) {
    return <div className="mlt-noenv">
      <p>{kind.name === 'Volume' ? 'Notes keep the volume of the sample, and fade over Release when let go.' : 'Notes stay where the Pan of their sample puts them.'}</p>
      <button className="tg" onClick={() => onChange(plainEnvelope(kind.hold, kind.end), `Added a ${name} envelope`)} data-tip={X.env.text} data-tip-title={X.env.label}>Add an envelope</button>
    </div>;
  }
  const span = dragSpan ?? Math.max(0.1, envelopeEnd(env) * 1.15), at = Math.min(chosen, env.points.length - 1), point = env.points[at];
  const x = (s: number) => PAD + (s / span) * (W - 2 * PAD), y = (v: number) => PAD + ((1 - v) / (1 - kind.low)) * (H - 2 * PAD);
  const place = (e: React.PointerEvent | React.MouseEvent, of = span) => {
    const r = svg.current!.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W, py = ((e.clientY - r.top) / r.height) * H;
    return { secs: Math.max(0, ((px - PAD) / (W - 2 * PAD)) * of), value: clamp(1 - ((py - PAD) / (H - 2 * PAD)) * (1 - kind.low), kind.low, 1) };
  };
  const add = (secs: number, value: number) => {
    const r = addPoint(env, secs, value);
    if (r) { onChange(r.env, `Added a point to the ${name} envelope`); setChosen(r.index); }
  };
  /** Puts a point halfway to the next one, or a little after the last. */
  const addNext = () => {
    const next = env.points[at + 1], secs = next ? (point[0] + next[0]) / 2 : point[0] + Math.max(0.1, span * 0.1);
    add(secs, envelopeValue(env, secs));
  };
  const remove = () => { onChange(removePoint(env, at), `Removed a point of the ${name} envelope`); setChosen(Math.max(0, at - 1)); };
  const change = (e: Envelope, what: string) => onChange(e, `${what} of the ${name} envelope`);
  const without = (key: 'hold' | 'loop') => { const { [key]: _gone, ...rest } = env; return rest; };
  const isHold = env.hold === at, start = env.loop?.[0], end = env.loop?.[1], last = env.points.length - 1;
  const loopFrom = () => change(start === at ? without('loop') : { ...env, loop: [at, end !== undefined && end > at ? end : last] }, 'Changed the loop');
  const loopTo = () => change(end === at ? without('loop') : { ...env, loop: [start !== undefined && start < at ? start : 0, at] }, 'Changed the loop');
  const drop = () => { drag.current = null; setDragSpan(null); };
  return (
    <div className="mlt-env">
      <svg ref={svg} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`${kind.name} envelope`} data-tip={X.points.text} data-tip-title={X.points.label}
        onDoubleClick={e => { if (!(e.target as Element).closest('.mlt-pt')) { const p = place(e); add(p.secs, p.value); } }}>
        {env.loop && <rect className="mlt-envloop" x={x(env.points[env.loop[0]][0])} width={x(env.points[env.loop[1]][0]) - x(env.points[env.loop[0]][0])} y={0} height={H} />}
        {kind.low < 0 && <line className="mlt-mid" x1={0} x2={W} y1={y(0)} y2={y(0)} />}
        {env.hold !== undefined && <line className="mlt-hold" x1={x(env.points[env.hold][0])} x2={x(env.points[env.hold][0])} y1={0} y2={H} />}
        <polyline points={[...env.points.map(p => `${x(p[0])},${y(p[1])}`), `${W},${y(env.points[last][1])}`].join(' ')} style={{ stroke: def.color }} />
        {env.points.map((p, i) => (
          <g key={i} className={'mlt-pt' + (i === at ? ' on' : '')} transform={`translate(${x(p[0])} ${y(p[1])})`} tabIndex={0} role="button"
            aria-label={`Point ${i + 1}: ${sec(p[0])}, ${kind.say(p[1])}`} onFocus={() => setChosen(i)}
            onPointerDown={e => {
              if (e.button !== 0) return;
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              setChosen(i);
              drag.current = { i, span };
              setDragSpan(span);
              onBegin(`Moved a point of the ${name} envelope`);
            }}
            onPointerMove={e => { const d = drag.current; if (d?.i === i) { const to = place(e, d.span); onChange(movePoint(env, i, to.secs, to.value)); } }}
            onPointerUp={drop} onPointerCancel={drop}
            onKeyDown={e => {
              const by = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, 0.02], ArrowDown: [0, -0.02] }[e.key];
              if (by) { e.preventDefault(); if (!e.repeat) onBegin(`Moved a point of the ${name} envelope`); onChange(movePoint(env, i, p[0] + by[0], clamp(p[1] + by[1], kind.low, 1))); }
              if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); if (i > 0 && last > 1) remove(); }
            }}>
            <circle className="mlt-reach" r={13} /><circle r={4.5} />
          </g>
        ))}
        <EnvelopeDots places={places} put={secs => ({ x: Math.min(W, x(secs)), y: y(envelopeValue(env, secs)) })} />
      </svg>
      <p className="mlt-say">Point {at + 1} of {env.points.length}: {sec(point[0])}, {kind.say(point[1])}</p>
      <div className="mlt-envbtns">
        <button className="tg" disabled={env.points.length >= MAX_POINTS} onClick={addNext}>Add point</button>
        <button className="tg" disabled={at === 0 || last < 2} onClick={remove}>Remove</button>
        <button className={'tg' + (isHold ? ' on' : '')} aria-pressed={isHold} data-tip={X.hold.text} data-tip-title={X.hold.label}
          onClick={() => change(isHold ? without('hold') : { ...env, hold: at }, 'Changed where a held note waits: a point')}><span className="swled" />Hold here</button>
        <button className={'tg' + (start === at ? ' on' : '')} aria-pressed={start === at} disabled={at === last} data-tip={X.envloop.text} data-tip-title={X.envloop.label} onClick={loopFrom}><span className="swled" />Loop from</button>
        <button className={'tg' + (end === at ? ' on' : '')} aria-pressed={end === at} disabled={at === 0} data-tip={X.envloop.text} data-tip-title={X.envloop.label} onClick={loopTo}><span className="swled" />Loop to</button>
        <button className="tg" onClick={() => { onChange(undefined, `Took away the ${name} envelope`); setChosen(0); }}>No envelope</button>
      </div>
    </div>
  );
}
