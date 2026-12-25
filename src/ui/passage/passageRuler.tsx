// The bar numbers over the piano roll and the recording editor. Dragging along them chooses the bars and beats to play and record.
import type { ReactNode } from 'react';
import { rangeBetween, type BeatRange } from '../../core/passage';
import type { Clip } from '../../core/song';
import { snapTo, type Grid } from '../../core/timeline';
import { pressDrag } from '../tracks/pressDrag';

/** What the ruler needs of the view under it: the beat at a screen x, what scrolls, and the width of what covers its left side. */
export interface RulerView { beatAt(x: number): number; scroller: HTMLElement | null; inset: number }

/** The ruler. numbers: the bars to number, counted from 1, and the beat of the clip each starts at; left: where a beat of the clip is, in pixels; corner: what stands over the keys. */
export function PassageRuler({ clip, view, grid, numbers, zoom, left, range, corner, onChoose }: {
  clip: Clip; view: RulerView; grid: Grid; numbers: readonly { bar: number; beat: number }[]; zoom: number;
  left(beat: number): number; range?: BeatRange; corner?: ReactNode;
  /** Left out where no part can be chosen, as in a clip of the grid to launch, which plays as a whole. */
  onChoose?(range?: BeatRange): void;
}) {
  const { beatAt, scroller, inset } = view;
  /** Draws a range, or moves the end of the one there. A click chooses the whole clip again. */
  const down = (e: React.PointerEvent) => {
    if (!onChoose || e.button !== 0 || !e.isPrimary) return;
    const edge = (e.target as HTMLElement).dataset.edge, was = range;
    const fixed = was && edge ? (edge === 'start' ? was.to : was.from) : beatAt(e.clientX);
    pressDrag(e, {
      scroller, inset,
      click: () => { if (!edge) onChoose(undefined); },
      move: p => {
        const at = beatAt(p.clientX);
        // An end that is dragged snaps to the line nearest it, so that a range can be made smaller from either side
        const to = edge && grid && !p.altKey ? snapTo(clip.start + at, grid) - clip.start : at;
        onChoose(rangeBetween(clip, fixed, to, p.altKey ? 0 : grid) ?? was);
      },
      cancel: () => onChoose(was),
    });
  };
  return (
    <div className="roll-ruler">
      <div className="roll-corner">{corner}</div>
      <div className="roll-bars" onPointerDown={down} title={!onChoose ? undefined : range ? 'These bars and beats are played and recorded. Drag to choose others, or click for the whole clip.' : 'Drag to choose the bars and beats to play and record'}>
        {range && <div className="roll-range" style={{ left: left(range.from), width: (range.to - range.from) * zoom }}><i data-edge="start" /><i data-edge="end" /></div>}
        {numbers.map(n => <span key={n.bar} style={{ left: left(n.beat) }}>{n.bar}</span>)}
      </div>
    </div>
  );
}
