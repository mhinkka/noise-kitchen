// The picture of a wavetable: its waves one behind the other, the first in front, and bright among them the one that sounds now. Dragging up and
// down moves Position. What stands still is drawn once and kept, so that several of these in a rack cost little.
import { useRef } from 'react';
import { clamp } from '../../core/params';
import { faded } from '../../core/themes';
import { waveAt, type PreparedTable } from '../../core/wavetableBands';
import { warpedWave } from '../../core/waveWarp';
import { usePanel } from '../context';
import { prepareCanvas } from '../controls';
import { useRaf } from '../hooks';
import { colors, useTheme } from '../themes';
import { useTable } from './useTable';
import { useWavePlace } from './useWavePlace';

/** The most waves drawn, spread over the table. */
const MOST = 16;
/** How much of the height the row of waves takes, from front to back, and how far it leans to the right. */
const DEEP = 0.5, LEAN = 0.16;
const EDGE = 5;

/** Draws one wave at its depth, from 0 in front to 1 at the back. */
function trace(g: CanvasRenderingContext2D, wave: ArrayLike<number>, depth: number, W: number, H: number) {
  const w = (W - 2 * EDGE) * (1 - LEAN), left = EDGE + depth * LEAN * (W - 2 * EDGE), half = (H * (1 - DEEP)) / 2 - EDGE, mid = H - EDGE - half - depth * DEEP * H;
  g.beginPath();
  for (let i = 0; i <= wave.length; i++) g.lineTo(left + (i / wave.length) * w, mid - wave[i % wave.length] * half);
  g.stroke();
}

/** The waves behind the one that sounds, on a canvas of their own. */
function rowOf(t: PreparedTable, W: number, H: number, color: string): HTMLCanvasElement {
  const c = document.createElement('canvas'), dpr = devicePixelRatio || 1, g = c.getContext('2d')!, n = Math.min(MOST, t.frames);
  c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
  g.scale(dpr, dpr);
  g.fillStyle = colors().screenSoft;
  g.fillRect(0, 0, W, H);
  g.lineWidth = 1;
  for (let i = n - 1; i >= 0; i--) {
    const depth = n > 1 ? i / (n - 1) : 0;
    g.strokeStyle = faded(color, 0.5 - 0.3 * depth);
    trace(g, waveAt(t, depth, Math.round(W / 2)), depth, W, H);
  }
  return c;
}

/** The picture of what the module of this panel plays. onEdit: opens the editor, with a double-click. */
export function TablePicture({ onEdit }: { onEdit(): void }) {
  const { mod, spec, a } = usePanel(), position = useWavePlace(), X = spec.doc.extra!.view, theme = useTheme();
  const table = useTable(mod.wave), steps = mod.params.smooth < 0.5, kind = Math.round(mod.params.kind ?? 0), cv = useRef<HTMLCanvasElement>(null);
  const row = useRef<{ of: string; picture: HTMLCanvasElement } | null>(null), shown = useRef('');
  const warpOf = () => clamp(a.engine.automation.heard(a.engineId(mod.id), 'warp') ?? mod.params.warp ?? 0, 0, 1);
  useRaf(() => {
    const el = cv.current;
    if (!el) return;
    if (!table || table === 'missing') {
      const says = `${table ?? 'reading'} ${el.clientWidth} ${el.clientHeight} ${devicePixelRatio} ${theme}`, c = says === shown.current ? null : prepareCanvas(el);
      if (!c?.W) return;
      shown.current = says;
      c.g.fillStyle = colors().screenSoft;
      c.g.fillRect(0, 0, c.W, c.H);
      c.g.fillStyle = colors().screenDim;
      c.g.font = '600 12px "Barlow Condensed", sans-serif';
      c.g.textAlign = 'center';
      c.g.fillText(table ? 'Wavetable missing: open its file again' : 'Reading the wavetable…', c.W / 2, c.H / 2 + 4);
      return;
    }
    const pos = position(), of = [table.key, el.clientWidth, el.clientHeight, devicePixelRatio, theme, spec.def.color].join(), warp = kind ? warpOf() : 0, now = `${of} ${pos.toFixed(3)} ${steps} ${kind} ${warp.toFixed(3)}`;
    if (now === shown.current) return;
    const c = prepareCanvas(el);
    if (!c || !c.W) return;
    shown.current = now;
    if (row.current?.of !== of) row.current = { of, picture: rowOf(table, c.W, c.H, spec.def.color) };
    c.g.drawImage(row.current.picture, 0, 0, c.W, c.H);
    c.g.strokeStyle = colors().trace;
    c.g.lineWidth = 2;
    c.g.lineJoin = 'round';
    trace(c.g, warpedWave(waveAt(table, pos, kind ? 4 * Math.round(c.W) : c.W, steps), kind, warp), steps && table.frames > 1 ? Math.round(pos * (table.frames - 1)) / (table.frames - 1) : pos, c.W, c.H);
  });
  const drag = useRef<{ y: number; from: number } | null>(null);
  const drop = () => { if (drag.current) a.grabKnob(mod.id, 'pos', false); drag.current = null; };
  return (
    <canvas ref={cv} className="wt-view" data-tip={X.text} data-tip-title={X.label}
      onPointerDown={e => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        a.touchKnob();
        a.grabKnob(mod.id, 'pos', true);
        drag.current = { y: e.clientY, from: a.engine.automation.heard(a.engineId(mod.id), 'pos') ?? mod.params.pos };
      }}
      onPointerMove={e => {
        const d = drag.current;
        // From front to back takes about the height of the row, whatever the zoom of the rack
        if (d) a.turnKnob(mod.id, 'pos', clamp(d.from + (d.y - e.clientY) / (e.currentTarget.getBoundingClientRect().height * 0.8), 0, 1));
      }}
      onPointerUp={drop} onPointerCancel={drop} onDoubleClick={onEdit} />
  );
}
