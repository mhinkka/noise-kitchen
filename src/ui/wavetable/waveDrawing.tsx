// The chosen frame of a wavetable, large, to draw on: freely, or point by point. The picture stretches with the dialog, so points are drawn as
// elements over it, which stay round.
import { useRef, useState } from 'react';
import { clamp } from '../../core/params';
import { canDropPoint, drawnFrame, drawnOver, GRID_X, GRID_Y, pointMoved, snapHeight, snapPlace, withoutPoint, withPoint } from '../../core/waveEdits';
import { shapeOf, type WavePoint } from '../../core/waveFrame';
import type { WaveEdit } from './useWaveEdit';

/** How near a point a press takes hold of it, in pixels: a finger is less exact than a mouse. */
const REACH = { mouse: 9, touch: 20 };
/** The height drawn for a wave: 1 is a little below the edge, so that its top can be seen and pressed. */
const TOP = 1.08;
const down = (v: number) => ((TOP - v) / (2 * TOP)) * 100;

/** Lines of the grid, or only the middle without it. */
function Grid({ on }: { on: boolean }) {
  return <>
    {on && Array.from({ length: GRID_X - 1 }, (_, i) => <line key={`x${i}`} x1={((i + 1) * 100) / GRID_X} x2={((i + 1) * 100) / GRID_X} y1={0} y2={100} />)}
    {on && Array.from({ length: 2 * GRID_Y + 1 }, (_, i) => <line key={`y${i}`} x1={0} x2={100} y1={down(1 - i / GRID_Y)} y2={down(1 - i / GRID_Y)} />)}
    <line className="wt-mid" x1={0} x2={100} y1={down(0)} y2={down(0)} />
  </>;
}

/** The drawing. lines: points are placed and dragged, in place of drawing freely; grid: it keeps to the grid. */
export function WaveDrawing({ edit, lines, grid }: { edit: WaveEdit; lines: boolean; grid: boolean }) {
  const { frame, at } = edit, shape = shapeOf(frame), area = useRef<HTMLDivElement>(null);
  /** The point chosen, by its number. */
  const [chosen, setChosen] = useState<number | null>(null), point = chosen !== null && chosen < shape.length ? chosen : null;
  /** What a press holds: the shape as it is being changed, where the pointer was, the point it moves, and whether its undo step is recorded: one for the whole drag. */
  const drag = useRef<{ shape: readonly WavePoint[]; last: WavePoint; i: number; begun: boolean } | null>(null);
  /** When a press last put a point there, so that a double-click does not take it away again. */
  const added = useRef(-Infinity);
  const place = (e: { clientX: number; clientY: number }): WavePoint => {
    const r = area.current!.getBoundingClientRect();
    return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp(TOP - ((e.clientY - r.top) / r.height) * 2 * TOP, -1, 1)];
  };
  const snapped = ([x, v]: WavePoint): WavePoint => (grid ? [snapPlace(x), snapHeight(v)] : [x, v]);
  const near = (e: React.PointerEvent) => {
    const r = area.current!.getBoundingClientRect(), reach = e.pointerType === 'mouse' ? REACH.mouse : REACH.touch;
    let best = -1, least = reach;
    shape.forEach(([x, v], i) => { const d = Math.hypot(e.clientX - r.left - x * r.width, e.clientY - r.top - (down(v) / 100) * r.height); if (d < least) { least = d; best = i; } });
    return best;
  };
  const dropPoint = (i: number) => { edit.setFrame({ points: withoutPoint(shape, i) }, `Removed a point of frame ${at + 1}`); setChosen(null); };

  const press = (e: React.PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.preventDefault();
    area.current!.focus();
    area.current!.setPointerCapture(e.pointerId);
    const p = place(e);
    if (!lines) {
      const s = drawnOver(shape, p, p, grid);
      edit.begin(`Drew on frame ${at + 1}`);
      edit.setFrame(drawnFrame(s));
      drag.current = { shape: s, last: p, i: -1, begun: true };
      return;
    }
    const i = near(e), more = i < 0 ? withPoint(shape, snapped(p)) : null;
    if (i < 0 && !more) return;
    if (more) added.current = e.timeStamp;
    drag.current = { shape: more?.points ?? shape, last: p, i: more?.index ?? i, begun: !!more };
    setChosen(drag.current.i);
    if (more) { edit.begin(`Added a point to frame ${at + 1}`); edit.setFrame({ points: more.points }); }
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (lines) {
      const p = place(e);
      // A press that shakes a little is no drag yet
      if (!d.begun && Math.hypot(p[0] - d.last[0], p[1] - d.last[1]) < 0.004) return;
      if (!d.begun) { edit.begin(`Moved a point of frame ${at + 1}`); d.begun = true; }
      d.shape = pointMoved(d.shape, d.i, snapped(p));
      edit.setFrame({ points: d.shape });
      return;
    }
    // Everything the pointer passed since the last picture, so that quick strokes stay round
    const passed = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const ev of passed.length ? passed : [e.nativeEvent]) { const p = place(ev); d.shape = drawnOver(d.shape, d.last, p, grid); d.last = p; }
    edit.setFrame(drawnFrame(d.shape));
  };
  const drop = () => { drag.current = null; };
  const key = (e: React.KeyboardEvent) => {
    if (!lines) return;
    if (e.key === 'PageDown' || e.key === 'PageUp') {
      e.preventDefault();
      setChosen(clamp((point ?? -1) + (e.key === 'PageDown' ? 1 : -1), 0, shape.length - 1));
      return;
    }
    if (point === null) return;
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
    if (by && !e.altKey) {
      e.preventDefault();
      if (!e.repeat) edit.begin(`Moved a point of frame ${at + 1}`);
      const [x, v] = shape[point];
      edit.setFrame({ points: pointMoved(shape, point, [x + by[0] / (grid ? GRID_X : 200), v + by[1] / (grid ? GRID_Y : 50)]) });
    }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); if (canDropPoint(shape)) dropPoint(point); }
  };
  const says = lines
    ? point !== null ? `Point ${point + 1} of ${shape.length}: ${Math.round(shape[point][0] * 100)}% of the round, height ${Math.round(shape[point][1] * 100)}%` : `${shape.length} points. Click to add one, drag to move it, double-click to remove it.`
    : 'Drag across the wave to draw it. One round of it is shown.';
  return <>
    <div ref={area} className="wt-area" tabIndex={0} role="application" aria-label={`Frame ${at + 1}: ${says}`}
      onPointerDown={press} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} onKeyDown={key}
      onDoubleClick={e => { const i = lines && e.timeStamp - added.current > 700 && point !== null ? point : -1; e.preventDefault(); if (i >= 0 && canDropPoint(shape)) dropPoint(i); }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <Grid on={grid} />
        <polyline className="wt-line" points={[[0, shape[0][1]], ...shape, [1, shape[shape.length - 1][1]]].map(([x, v]) => `${x * 100},${down(v)}`).join(' ')} />
      </svg>
      {lines && shape.map(([x, v], i) => <i key={i} className={'wt-dot' + (i === point ? ' on' : '')} style={{ left: `${x * 100}%`, top: `${down(v)}%` }} />)}
    </div>
    <p className="wt-say">
      <span>{says}</span>
      {lines && <button disabled={point === null || !canDropPoint(shape)} onClick={() => dropPoint(point!)}>Remove point</button>}
    </p>
  </>;
}
