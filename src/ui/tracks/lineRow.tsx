// One row under a track: the line that a knob of its instrument follows along the song, with its points. At the left are a button that folds
// the row to a thin strip, the knob's name, its value at the playhead and a menu.
import { memo, useEffect, useRef, useState } from 'react';
import type { Transport } from '../../audio/transport';
import { lineAt, stepped, type Line } from '../../core/automation';
import { fromHeights, toHeights } from '../../core/linePoints';
import { clamp, parseValue, toNorm } from '../../core/params';
import type { Song } from '../../core/song';
import { barBeat } from '../../core/songTime';
import type { Grid } from '../../core/timeline';
import { unswung } from '../../core/swing';
import { putLine, type TrackLine } from '../../core/trackLines';
import type { ParamDef } from '../../core/types';
import { useRaf } from '../hooks';
import { ModuleMenu } from '../moduleMenu';
import { lineClipboard } from './lineClipboard';
import type { Draft, SongEdits } from './songEdits';
import type { TimelineView } from './useClips';
import { HEIGHT, useLinePoints, yOf } from './useLinePoints';

/** A value as the knob shows it. */
const textOf = (pd: ParamDef, v: number) => (pd.fmt ? pd.fmt(v) : v.toFixed(2));

/** The height of a folded row's strip, which shows the line small. */
const FOLDED = 20;

/** The line itself, with the ground under it filled: as tall as an open row, or as the strip of a folded one. */
const Drawn = memo(function Drawn({ points, pd, zoom, width, height = HEIGHT }: { points: Line; pd: ParamDef; zoom: number; width: number; height?: number }) {
  const y = (v: number) => (height === HEIGHT ? yOf(toNorm(pd, v)) : 3 + (1 - toNorm(pd, v)) * (height - 6));
  const at = points.map(([beat, v]) => [(beat * zoom).toFixed(1), y(v).toFixed(1)]);
  const d = `M0 ${at[0][1]}` + at.map(([x, v]) => (stepped(pd) ? `H${x}V${v}` : `L${x} ${v}`)).join('') + `H${width}`;
  return <svg width={width} height={height} aria-hidden="true"><path className="ln-fill" d={`${d}V${height}H0z`} /><path className="ln-line" d={d} /></svg>;
});

/**
 * The row. line: as it is shown, with a drag's change; own: the knob's own value; beats: how many the timeline shows; look: a request to bring it into view, by a new object.
 * folded: shown as a thin strip, whose points cannot be reached; onFold folds it or opens it, and with all, every line of the track.
 */
export function LineRow({ trackId, line, own, song, beats, zoom, grid, transport, view, draft, edits, look, folded, onFold, onShow, flash }: {
  trackId: string; line: TrackLine; own: number; song: Song; beats: number; zoom: number; grid: Grid; transport: Transport; view: TimelineView; draft: Draft; edits: SongEdits;
  look: object | null; folded: boolean; onFold(on: boolean, all?: boolean): void; onShow(trackId: string): void; flash(text: string): void;
}) {
  const { pd, points, name } = line;
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const row = useRef<HTMLDivElement>(null), area = useRef<HTMLDivElement>(null), value = useRef<HTMLSpanElement>(null), says = useRef<HTMLSpanElement>(null), shown = useRef('');

  const say = (v: number | null, e: { clientX: number; clientY: number }) => {
    const el = says.current;
    if (!el) return;
    el.hidden = v === null;
    if (v === null) return;
    const r = el.parentElement!.getBoundingClientRect();
    el.textContent = textOf(pd, v);
    // Beside the pointer, on the side with more room above or below it
    el.style.transform = `translate(${e.clientX - r.left + 12}px,${e.clientY - r.top > HEIGHT / 2 ? 3 : HEIGHT - 21}px)`;
  };
  const on = useLinePoints({
    area, line, zoom, grid, view, draft, edits, onSay: say, put: (s, next) => putLine(s, trackId, line, next),
    onMenu: (x, y) => setMenu({ x, y }),
  });

  useRaf(() => {
    const text = textOf(pd, lineAt(points, pd, unswung(transport.position(), song.swing)));
    if (text !== shown.current && value.current) value.current.textContent = shown.current = text;
  }, true);

  useEffect(() => {
    if (!look) return;
    row.current?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    row.current?.animate?.([{ filter: 'brightness(1.9)' }, { filter: 'none' }], 900);
  }, [look]);

  const copy = () => { lineClipboard.write(toHeights(points, pd)); flash(`Copied the line of ${name}. Paste puts it on the line of another knob.`); };
  const paste = () => {
    const copied = lineClipboard.read();
    if (copied) on.change(fromHeights(copied, pd), `Pasted the line of ${name}`); else flash('Nothing to paste yet: copy a line first.');
  };
  const pickAct = (act: string) => {
    if (act === 'points') on.remove();
    else if (act === 'all') on.all();
    else if (act === 'copy') copy();
    else if (act === 'paste') paste();
    else if (act === 'clear') on.change([[0, own]], `Cleared the line of ${name}`);
    else if (act === 'remove') { on.change([], `Removed the line of ${name}`); flash(`Removed the line of ${name}. The knob keeps its own value. Undo brings the line back.`); }
    else if (act === 'foldall') onFold(true, true);
    else if (act === 'openall') onFold(false, true);
  };
  const key = (e: React.KeyboardEvent) => {
    const ctrl = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey, k = e.key.toLowerCase();
    const take = e.target !== e.currentTarget ? false : ctrl && k === 'c' ? (copy(), true) : ctrl && k === 'v' ? (paste(), true) : on.key(e);
    // Else the tracks would take it as meant for clips
    if (take) { e.preventDefault(); e.stopPropagation(); }
  };
  const n = on.picked.length, left = (b: number) => b * zoom;
  return (
    <div className={'ln-row' + (folded ? ' folded' : '')} ref={row}>
      <div className="trk-head ln-head" onContextMenu={e => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }}>
        <button className="ln-fold" aria-expanded={!folded} aria-label={`${folded ? 'Open' : 'Fold'} the line of ${name}`} onClick={() => onFold(!folded)}
          title={folded ? 'Open the line, to see and move its points' : 'Fold the line to a thin strip, to make room'}>{folded ? '▸' : '▾'}</button>
        <span className="ln-name" title={`${name} follows this line while the song plays`}>{name}</span>
        <span className="ln-value" ref={value} title="The value of the line at the playhead" />
        <button className="trk-more" aria-haspopup="menu" aria-label={`Menu of the line of ${name}`} title="Copy, clear or remove this line"
          onClick={e => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.left, y: r.bottom + 2 }); }}>⋯</button>
      </div>
      {folded ? (
        <div className="tl-lane ln-area ln-strip" style={{ minHeight: FOLDED }} onClick={() => onFold(false)} title="Click to open the line">
          <Drawn points={points} pd={pd} zoom={zoom} width={beats * zoom} height={FOLDED} />
        </div>
      ) : <div className="tl-lane ln-area" ref={area} tabIndex={0} role="group" style={{ minHeight: HEIGHT }}
        aria-label={`Line of ${name}, ${points.length} point${points.length === 1 ? '' : 's'}: ${points.slice(0, 20).map(p => `${textOf(pd, p[1])} at ${barBeat(p[0], song)}`).join(', ')}`}
        onPointerDown={e => { if (e.button === 0) onShow(trackId); on.down(e); }} onPointerMove={on.over} onPointerLeave={e => { if (!e.buttons) say(null, e); }} onContextMenu={on.context} onKeyDown={key}>
        <Drawn points={points} pd={pd} zoom={zoom} width={beats * zoom} />
        {points.map(([beat, v], i) => <i key={i} className={'ln-pt' + (on.picked.includes(i) ? ' sel' : '')} style={{ left: left(beat), top: yOf(toNorm(pd, v)) }} />)}
        {on.box && <div className="ln-box" style={{
          left: left(Math.min(on.box.a.beat, on.box.b.beat)), width: left(Math.abs(on.box.a.beat - on.box.b.beat)),
          top: yOf(Math.max(on.box.a.travel, on.box.b.travel)), height: Math.abs(yOf(on.box.a.travel) - yOf(on.box.b.travel)),
        }} />}
        <span className="ln-says" ref={says} hidden />
      </div>}
      {menu && (
        <ModuleMenu x={menu.x} y={menu.y} title={n ? `${name}, ${n === 1 ? 'one point' : `${n} points`}` : name} onClose={() => setMenu(null)} onPick={pickAct}
          items={[
            ...(n ? [{ act: 'points', label: n === 1 ? 'Remove the point' : `Remove ${n} points`, keys: 'Del' }] : []),
            { act: 'all', label: 'Select all points', keys: 'Ctrl+A' },
            { act: 'copy', label: 'Copy the line', keys: 'Ctrl+C', sep: true },
            { act: 'paste', label: 'Paste a line over this', keys: 'Ctrl+V', disabled: !lineClipboard.read() },
            { act: 'clear', label: 'Start over with one point', sep: true },
            { act: 'remove', label: 'Remove the line' },
            ...(trackId ? [
              { act: 'foldall', label: 'Fold every line of the track', sep: true },
              { act: 'openall', label: 'Open every line of the track' },
            ] : []),
          ]}>
          {n > 0 && <ValueField pd={pd} value={points[on.picked[0]][1]} onSet={v => { on.set(v); setMenu(null); }} />}
        </ModuleMenu>
      )}
    </div>
  );
}

/** Asks for the value of the picked points, as the knob's own box does. Enter sets it. */
function ValueField({ pd, value, onSet }: { pd: ParamDef; value: number; onSet(v: number): void }) {
  const field = useRef<HTMLInputElement>(null);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    // After the menu, which gives the keyboard to its first entry
    const t = requestAnimationFrame(() => { field.current?.focus(); field.current?.select(); });
    return () => cancelAnimationFrame(t);
  }, []);
  return (
    <label className="tl-numberfield">
      <input ref={field} defaultValue={textOf(pd, value)} aria-label="Value" aria-invalid={bad} spellCheck={false} autoComplete="off"
        onKeyDown={e => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          const v = parseValue(pd, e.currentTarget.value, value);
          if (v === null) setBad(true); else onSet(clamp(v, pd.min, pd.max));
        }} />
      {bad ? `from ${textOf(pd, pd.min)} to ${textOf(pd, pd.max)}` : 'then Enter'}
    </label>
  );
}
