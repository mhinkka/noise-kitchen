// The strip on which the line of a knob is drawn and its points are worked on, with its menu: in a row under a track (lineRow.tsx), and under the notes and
// recordings in their editors (../roll/knobStrip.tsx).
import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { stepped, type Line } from '../../core/automation';
import { fromHeights, toHeights } from '../../core/linePoints';
import { clamp, parseValue, toNorm } from '../../core/params';
import type { Song } from '../../core/song';
import { barBeat } from '../../core/songTime';
import type { Grid } from '../../core/timeline';
import { putLine, type TrackLine } from '../../core/trackLines';
import type { ParamDef } from '../../core/types';
import { ModuleMenu, type ModMenuItem } from '../moduleMenu';
import { lineClipboard } from './lineClipboard';
import type { Draft, SongEdits } from './songEdits';
import { HEIGHT, useLinePoints, yOf, type LineView } from './useLinePoints';

/** A value as the knob shows it. */
export const textOf = (pd: ParamDef, v: number) => (pd.fmt ? pd.fmt(v) : v.toFixed(2));

/** The line itself, with the ground under it filled. from: the beat at the left edge; room: what is left free above and below it, in pixels, if not as in an open strip. */
export const DrawnLine = memo(function DrawnLine({ points, pd, zoom, width, from = 0, height = HEIGHT, room }: { points: Line; pd: ParamDef; zoom: number; width: number; from?: number; height?: number; room?: number }) {
  const y = (v: number) => yOf(toNorm(pd, v), height, room);
  const at = points.map(([beat, v]) => [((beat - from) * zoom).toFixed(1), y(v).toFixed(1)]);
  const d = `M${Math.min(0, +at[0][0])} ${at[0][1]}` + at.map(([x, v]) => (stepped(pd) ? `H${x}V${v}` : `L${x} ${v}`)).join('') + `H${Math.max(width, +at[at.length - 1][0])}`;
  return <svg width={width} height={height} aria-hidden="true"><path className="ln-fill" d={`${d}V${height}H${Math.min(0, +at[0][0])}z`} /><path className="ln-line" d={d} /></svg>;
});

/** What a strip is for. trackId: '' for the master volume; line: as it is shown, with a drag's change; own: the knob's own value; more: further entries of its menu, carried out by onMore. */
export interface LineStripOf {
  trackId: string; line: TrackLine; own: number; song: Song; zoom: number; grid: Grid; view: LineView; draft: Draft; edits: SongEdits; flash(text: string): void;
  more?: readonly ModMenuItem[]; onMore?(act: string): void;
  /** The beat at its left edge, and its height in pixels. */
  from?: number; height?: number;
}

/** The strip's parts: what fills its area, what the area takes, and the menu, which openMenu opens. onPress: what a press does besides. */
export function useLineStrip({ trackId, line, own, song, zoom, grid, view, draft, edits, flash, more = [], onMore, from = 0, height = HEIGHT }: LineStripOf) {
  const { pd, points, name } = line;
  const [menu, openMenu] = useState<{ x: number; y: number } | null>(null);
  const area = useRef<HTMLDivElement>(null), says = useRef<HTMLSpanElement>(null);

  const say = (v: number | null, e: { clientX: number; clientY: number }) => {
    const el = says.current;
    if (!el) return;
    el.hidden = v === null;
    if (v === null) return;
    const r = el.parentElement!.getBoundingClientRect();
    el.textContent = textOf(pd, v);
    // Beside the pointer, on the side with more room above or below it
    el.style.transform = `translate(${e.clientX - r.left + 12}px,${e.clientY - r.top > height / 2 ? 3 : height - 21}px)`;
  };
  const on = useLinePoints({
    area, line, zoom, height, grid, view, draft, edits, onSay: say, put: (s, next) => putLine(s, trackId, line, next),
    onMenu: (x, y) => openMenu({ x, y }),
  });

  const copy = () => { lineClipboard.write(toHeights(points, pd)); flash(`Copied the line of ${name}. Paste puts it on the line of another knob.`); };
  const paste = () => {
    const copied = lineClipboard.read();
    if (copied) on.change(fromHeights(copied, pd), `Pasted the line of ${name}`); else flash('Nothing to paste yet: copy a line first.');
  };
  const pick = (act: string) => {
    if (act === 'points') on.remove();
    else if (act === 'all') on.all();
    else if (act === 'copy') copy();
    else if (act === 'paste') paste();
    else if (act === 'clear') on.change([[0, own]], `Cleared the line of ${name}`);
    else if (act === 'remove') { on.change([], `Removed the line of ${name}`); flash(`Removed the line of ${name}. The knob keeps its own value. Undo brings the line back.`); }
    else onMore?.(act);
  };
  const key = (e: React.KeyboardEvent) => {
    const ctrl = (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey, k = e.key.toLowerCase();
    const take = e.target !== e.currentTarget ? false : ctrl && k === 'c' ? (copy(), true) : ctrl && k === 'v' ? (paste(), true) : on.key(e);
    // Else the view around it would take it as meant for clips or notes
    if (take) { e.preventDefault(); e.stopPropagation(); }
  };
  const n = on.picked.length, x = (beat: number) => (beat - from) * zoom, y = (travel: number) => yOf(travel, height);

  /** The points and what is drawn over them; under them goes the line. */
  const inside: ReactNode = <>
    {points.map(([beat, v], i) => <i key={i} className={'ln-pt' + (on.picked.includes(i) ? ' sel' : '')} style={{ left: x(beat), top: y(toNorm(pd, v)) }} />)}
    {on.box && <div className="ln-box" style={{
      left: x(Math.min(on.box.a.beat, on.box.b.beat)), width: Math.abs(on.box.a.beat - on.box.b.beat) * zoom,
      top: y(Math.max(on.box.a.travel, on.box.b.travel)), height: Math.abs(y(on.box.a.travel) - y(on.box.b.travel)),
    }} />}
    <span className="ln-says" ref={says} hidden />
  </>;
  return {
    openMenu: (x: number, y: number) => openMenu({ x, y }), inside,
    /** What the area takes. onPress: what a press does besides. */
    area: (onPress?: () => void) => ({
      ref: area, tabIndex: 0, role: 'group',
      'aria-label': `Line of ${name}, ${points.length} point${points.length === 1 ? '' : 's'}: ${points.slice(0, 20).map(p => `${textOf(pd, p[1])} at ${barBeat(p[0], song)}`).join(', ')}`,
      onPointerDown: (e: React.PointerEvent) => { if (e.button === 0) onPress?.(); on.down(e); }, onPointerMove: on.over, onPointerLeave: (e: React.PointerEvent) => { if (!e.buttons) say(null, e); }, onContextMenu: on.context, onKeyDown: key,
    }),
    menu: menu && (
      <ModuleMenu x={menu.x} y={menu.y} title={n ? `${name}, ${n === 1 ? 'one point' : `${n} points`}` : name} onClose={() => openMenu(null)} onPick={pick}
        items={[
          ...(n ? [{ act: 'points', label: n === 1 ? 'Remove the point' : `Remove ${n} points`, keys: 'Del' }] : []),
          { act: 'all', label: 'Select all points', keys: 'Ctrl+A' },
          { act: 'copy', label: 'Copy the line', keys: 'Ctrl+C', sep: true },
          { act: 'paste', label: 'Paste a line over this', keys: 'Ctrl+V', disabled: !lineClipboard.read() },
          { act: 'clear', label: 'Start over with one point', sep: true },
          { act: 'remove', label: 'Remove the line', tip: 'Takes the line away from the whole song. The knob keeps its own value.' },
          ...more,
        ]}>
        {n > 0 && <ValueField pd={pd} value={points[on.picked[0]][1]} onSet={v => { on.set(v); openMenu(null); }} />}
      </ModuleMenu>
    ),
  };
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
