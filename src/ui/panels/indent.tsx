// The right edge of INDENT (modules/indent.ts), which is dragged to make the space wider or narrower.
import { useRef } from 'react';
import { clamp } from '../../core/params';
import { usePanel } from '../context';
import { HP_PX } from '../rackUnit';

/** The edge: all that INDENT has besides the empty space, which the frame draws. */
export default function IndentPanel() {
  const { mod, spec: { def, doc }, a } = usePanel();
  const pd = def.params[0], width = mod.params[pd.id] ?? pd.def;
  /** The drag: where it began, how wide the space was then, and how many screen pixels an HP takes at the rack's zoom. */
  const drag = useRef<{ x: number; width: number; hp: number } | null>(null);
  const turn = (v: number) => { const to = clamp(Math.round(v), pd.min, pd.max); if (to !== width) a.turnKnob(mod.id, pd.id, to); };
  const end = () => { drag.current = null; };
  return (
    <span className="indent-edge" role="slider" tabIndex={0} aria-label={`${def.name} ${pd.label}`} aria-valuemin={pd.min} aria-valuemax={pd.max} aria-valuenow={width} aria-valuetext={pd.fmt!(width)}
      data-tip-title={`${def.name} · ${pd.fmt!(width)}`}
      data-tip={`${doc.purpose} Drag this edge to change how wide it is, and the empty space itself to move it. To remove it, click the space and press Delete.`}
      onPointerDown={e => {
        if (e.button !== 0) return;
        e.stopPropagation();
        const space = e.currentTarget.parentElement!;
        drag.current = { x: e.clientX, width, hp: HP_PX * space.getBoundingClientRect().width / space.offsetWidth };
        e.currentTarget.setPointerCapture(e.pointerId);
        a.touchKnob();
      }}
      onPointerMove={e => { const d = drag.current; if (d) turn(d.width + (e.clientX - d.x) / d.hp); }}
      onPointerUp={end} onPointerCancel={end}
      onKeyDown={e => {
        const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!by || e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) a.touchKnob();
        turn(width + by * (e.shiftKey ? 5 : 1));
      }} />
  );
}
