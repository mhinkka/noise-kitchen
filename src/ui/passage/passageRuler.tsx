// The bar numbers over the piano roll and the recording editor. Dragging along them chooses the bars and beats to play and record.
import type { ReactNode } from 'react';
import { endNear, rangeMoved, rangeBetween, rangeDragged, type BeatRange } from '../../core/passage';
import type { Clip } from '../../core/song';
import { type Grid } from '../../core/timeline';
import { pressDrag } from '../tracks/pressDrag';

/** What the ruler needs of the view under it: the beat at a screen x, what scrolls, and the width of what covers its left side. */
export interface RulerView { beatAt(x: number): number; scroller: HTMLElement | null; inset: number }

/** What moves the chosen beats and what is in them. preview: shows them elsewhere while they are dragged, or null where they were; commit: leaves them there. */
export interface RangeMover { preview(to: BeatRange | null): void; commit(to: BeatRange): void }

/** How far from an end of the range a press takes hold of it, in pixels. The mouse shows it by its pointer (.roll-range i). */
const REACH = { mouse: 10, touch: 22 };

/** The ruler. numbers: the bars to number, counted from 1, and the beat of the clip each starts at; left: where a beat of the clip is, in pixels; corner: what stands over the keys. */
export function PassageRuler({ clip, view, grid, numbers, zoom, left, range, corner, lines, mover, onChoose, onPreview, onPick, onMenu }: {
  clip: Clip; view: RulerView; grid: Grid; numbers: readonly { bar: number; beat: number }[]; zoom: number;
  left(beat: number): number; range?: BeatRange; corner?: ReactNode;
  /** The lines of the bars, as a CSS background (barLines), where they go on up from what is under the ruler. */
  lines?: string;
  /** Left out where no part can be chosen, as in a clip of the grid to launch, which plays as a whole. */
  onChoose?(range?: BeatRange): void;
  /** Shows a range while it is dragged; null when the drag is given up. */
  onPreview(range: BeatRange | null): void;
  /** Moves the chosen beats when they are dragged. Without it a drag from among them draws others. */
  mover?: RangeMover;
  /** A double-click on the chosen beats. With it a click on them does nothing; without it that chooses the whole clip, as a click elsewhere does. */
  onPick?(): void;
  /** Opens the menu for a point of the screen, in the chosen beats or beside them. */
  onMenu?(x: number, y: number): void;
}) {
  const { beatAt, scroller, inset } = view;
  /** Whether a point of the screen is over the chosen beats. */
  const overRange = (x: number) => { const at = beatAt(x); return !!range && at >= range.from && at <= range.to; };
  /** Draws a range, or moves the one there or an end of it. A click elsewhere chooses the whole clip again. */
  const down = (e: React.PointerEvent) => {
    if (!onChoose || e.button !== 0 || !e.isPrimary) return;
    const at = beatAt(e.clientX), edge = range && endNear(range, at, REACH[e.pointerType === 'mouse' ? 'mouse' : 'touch'] / zoom);
    // An end moves from where it is, not to where it was taken hold of
    const [fixed, off] = range && edge ? (edge === 'start' ? [range.to, at - range.from] : [range.from, at - range.to]) : [at, 0];
    let dragged: BeatRange | undefined;
    const held = !edge && mover && range && overRange(e.clientX) ? range : undefined;
    pressDrag(e, {
      scroller, inset, sideways: true,
      hold: onMenu,
      click: () => { if (!edge && !(onPick && overRange(e.clientX))) onChoose(undefined); },
      move: p => {
        if (held) { mover!.preview(dragged = rangeMoved(clip, held, beatAt(p.clientX) - at, p.altKey ? 0 : grid)); return; }
        const next = (edge ? rangeDragged : rangeBetween)(clip, fixed, beatAt(p.clientX) - off, p.altKey ? 0 : grid);
        // Nothing is left where both ends meet, so what was there stays
        if (next) onPreview(dragged = next);
      },
      drop: () => { if (held && dragged) mover!.commit(dragged); else if (dragged) onChoose(dragged); else onPreview(null); },
      cancel: () => (held ? mover! : { preview: onPreview }).preview(null),
    });
  };
  return (
    <div className="roll-ruler">
      <div className="roll-corner">{corner}</div>
      <div className="roll-bars" style={{ background: lines }} onPointerDown={down} onDoubleClick={e => { if (overRange(e.clientX)) onPick?.(); }} onContextMenu={e => { if (onMenu) { e.preventDefault(); onMenu(e.clientX, e.clientY); } }} title={!onChoose ? undefined : range ? 'These bars and beats are played and recorded. ' + (mover ? 'Drag them to move them with their notes, or drag beside them to choose others,' : 'Drag to choose others,') + ' or click ' + (onPick ? 'beside them ' : '') + 'for the whole clip.' + (onPick ? ' Double-click them to select their notes, or none.' : '') + (onMenu ? ' Right-click for more.' : '') : 'Drag to choose the bars and beats to play and record.' + (onMenu ? ' Right-click for more.' : '')}>
        {range && <div className={'roll-range' + (mover ? ' movable' : '')} style={{ left: left(range.from), width: (range.to - range.from) * zoom }}><i /><i /></div>}
        {numbers.map(n => <span key={n.bar} style={{ left: left(n.beat) }}>{n.bar}</span>)}
      </div>
    </div>
  );
}
