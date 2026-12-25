// The two ends of a clip that can be dragged, on the timeline and in the recording editor, and the grips at the bottom corners of a recording
// that stretch it, which look like the grip of a dialog (dialogResize.tsx), which need no key and so serve fingers too. What a drag does is edgeDown in useClips.ts.
import { SPEEDS_TEXT } from '../../core/audioTime';
import type { Clip } from '../../core/song';

/** The least width of a clip that has room for the handles, in pixels: for a mouse, and for fingers, which need them larger and beside the ends. */
const ROOM = 40, FINGER_ROOM = 96;
const ENDS = ['start', 'end'] as const;
const TRIM_TIP = 'Drag to trim the recording, or to bring back what was trimmed. With Shift held, or by the grip with slanted lines below, it is stretched instead. Alt goes without the grid.';
const STRETCH_TIP = `Drag to make the recording last longer or shorter, at the same pitch, ${SPEEDS_TEXT}. The shorter, the rougher it sounds. Alt goes without the grid.`;

/** The ends and handles. width: of the clip, in pixels. onDown: one was pressed; stretch: by its handle. */
export function ClipEdges({ clip, width, onDown }: { clip: Clip; width: number; onDown(e: React.PointerEvent, edge: 'start' | 'end', stretch: boolean): void }) {
  const tip = clip.audio && { 'data-tip-title': 'Trim', 'data-tip': TRIM_TIP };
  return <>
    {ENDS.map(end => <i key={end} className={`tl-edge tl-edge-${end}`} {...tip} onPointerDown={e => onDown(e, end, false)} />)}
    {clip.audio && width >= ROOM && ENDS.map(end => (
      <i key={`stretch ${end}`} className={`tl-stretch tl-stretch-${end}` + (width < FINGER_ROOM ? ' tight' : '')} data-tip-title="Stretch" data-tip={STRETCH_TIP}
        onPointerDown={e => onDown(e, end, true)} onDoubleClick={e => e.stopPropagation()}><b>{+clip.length.toFixed(2)} beats</b></i>
    ))}
  </>;
}
