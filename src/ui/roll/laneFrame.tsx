// The strip under the notes of the piano roll, as all that is painted there has it: its name and buttons at the left, the area to paint on, what the
// clip does not play dark, and the value under the pointer in words.
import { useRef, type ReactNode, type RefObject } from 'react';

/** The strip's height, and the room left above and below the highest and lowest value, in pixels. */
export const LANE_HEIGHT = 92, LANE_EDGE = 8;

/**
 * The strip. head: its buttons; from: the beat at its left edge; beats: how many it shows; end: where the clip stops playing; say: the value at a pointer, in words;
 * part: the pixels drawn, where the whole may be too wide for a picture. Without a head it is as wide as the page. */
export function LaneFrame({ label, about, tip, head, area, from, beats, end, zoom, part, say, onDown, children }: {
  label: string; about: string; tip: string; head?: ReactNode; part?: { x0: number; wide: number }; area: RefObject<HTMLDivElement>; from: number; beats: number; end: number; zoom: number;
  say(e: { clientX: number; clientY: number }): string; onDown(e: React.PointerEvent): void; children: ReactNode;
}) {
  const says = useRef<HTMLSpanElement>(null);
  // Written straight into the page, as it changes with every move of the pointer
  const write = (text: string) => { if (says.current) says.current.textContent = text; };
  return (
    <div className="roll-lane" role="group" aria-label={about}>
      {head && <div className="roll-lanehead"><b>{label}</b>{head}</div>}
      <div className="roll-lanearea" ref={area} style={{ height: LANE_HEIGHT }} onPointerDown={onDown} onPointerMove={e => write(say(e))} onPointerLeave={() => write('')} title={tip}>
        <svg width={part?.wide ?? beats * zoom} height={LANE_HEIGHT} style={part && { marginLeft: part.x0 }} aria-hidden="true">{children}</svg>
        {from < 0 && <div className="roll-out" style={{ left: 0, width: -from * zoom }} />}
        <div className="roll-out" style={{ left: (end - from) * zoom, right: 0 }} />
        <span className="roll-lanesays" ref={says} />
      </div>
    </div>
  );
}
