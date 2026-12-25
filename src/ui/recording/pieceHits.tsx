// The marks at the hits of the recordings: a thin line at each, with a flag to press, which cuts there. Only those near what is in sight are drawn,
// as a long take has thousands.
import { memo, type RefObject } from 'react';
import { useViewPart } from './viewPart';

/** The marks. places: where, by the id of each piece, in beats; onCut: cuts a piece there. */
export const PieceHits = memo(function PieceHits({ places, zoom, width, scroller, onCut }: {
  places: ReadonlyMap<string, readonly number[]>; zoom: number; width: number; scroller: RefObject<HTMLElement>; onCut(clipId: string, beat: number): void;
}) {
  const { x0, wide } = useViewPart(scroller, width, zoom);
  return (
    <>
      {[...places].flatMap(([id, beats]) => beats.filter(b => b * zoom >= x0 && b * zoom <= x0 + wide).map(b => (
        <i key={`${id} ${b}`} className="rec-hit" style={{ left: b * zoom }}>
          <button tabIndex={-1} aria-label="Split at this hit" title="A hit: click to split here" onPointerDown={e => e.stopPropagation()} onClick={() => onCut(id, b)} />
        </i>
      )))}
    </>
  );
});
