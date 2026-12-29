// The borders of a selected part, to drag, or to move with the arrow keys: of the part of a recording in its editor, and of the part of a take in the rows of takes,
// wherever those show. A border only changes what is selected. The rule is in core/recordingPart.ts.
import { barBeat } from '../../core/songTime';
import type { Bars } from '../../core/bars';
import type { BeatRange } from '../../core/passage';
import { withBorder } from '../../core/recordingPart';
import { stepAt, type Grid } from '../../core/timeline';
import { pressDrag } from './pressDrag';
import type { TimelineView } from './useClips';

/** How far an arrow key moves a border while nothing snaps, in beats. */
const FREE_STEP = 0.25;

/** The two borders, as children of what draws the part. onPreview: shows the part as a drag would make it, or as it is again; onChange: gets it once that is over, or a key was pressed; onMenu: a finger rested on one, at a beat; onDrop: a drag is over. */
export function PartBorders({ part, view, grid, bars, onPreview, onChange, onMenu, onDrop }: {
  part: BeatRange; view: Pick<TimelineView, 'beatAt' | 'scroller' | 'inset'>; grid: Grid; bars: Bars;
  onPreview(part: BeatRange | null): void; onChange(part: BeatRange): void; onMenu(x: number, y: number, beat: number): void; onDrop(): void;
}) {
  const down = (e: React.PointerEvent, border: keyof BeatRange) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.stopPropagation();
    const was = part, off = was[border] - view.beatAt(e.clientX);
    let now = was;
    pressDrag(e, {
      scroller: view.scroller, inset: view.inset, sideways: true,
      hold: (x, y) => onMenu(x, y, was[border]),
      move: p => onPreview(now = withBorder(was, border, view.beatAt(p.clientX) + off, p.altKey ? 0 : grid)),
      drop: () => { onPreview(null); onChange(now); onDrop(); },
      cancel: () => onPreview(null),
    });
  };
  /** The arrow keys, by a step of the grid. */
  const key = (e: React.KeyboardEvent, border: keyof BeatRange) => {
    const way = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!way || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    const at = part[border], other = border === 'from' ? 'to' : 'from', next = withBorder(part, border, at + way * (stepAt(way < 0 ? at - 1e-3 : at, grid) || FREE_STEP), grid);
    // Not past the other border, or the key would then move that one
    if (next[other] === part[other]) onChange(next);
  };
  return <>
    {(['from', 'to'] as const).map(b => (
      <i key={b} className={`part-border part-border-${b}`} role="slider" tabIndex={0} aria-label={b === 'from' ? 'Start of the part' : 'End of the part'} aria-valuenow={+part[b].toFixed(2)} aria-valuemin={0} aria-valuetext={barBeat(part[b], bars)}
        onPointerDown={e => down(e, b)} onKeyDown={e => key(e, b)} />
    ))}
  </>;
}
