// The line at the place in the song the mouse is over, on the grid of Snap (an Observer store). The timeline, the piano roll and the recording editor
// all show it, whichever of them the mouse is over, and scroll to it unless Auto-scroll has them follow the playhead. Only the line is drawn again as the
// mouse moves.
import { useCallback, useEffect, useRef, useSyncExternalStore, type RefObject } from 'react';
import type { Transport } from '../../audio/transport';
import { intoSight, snapTo, type Grid } from '../../core/timeline';

/** A place in the song the mouse is over. */
export interface CursorAt {
  beat: number;
  /** The track whose clip or recordings the mouse is over, if it is in their editor and not on the timeline. */
  trackId?: string;
  /** Set in the editor of a clip of the grid to launch, which is at no place of the timeline. */
  apart?: boolean;
  /** Plays from a beat, set over the notes of the piano roll, where Space does that. It must stay the same function while the view is open. */
  play?(beat: number): void;
}

/** The place now, or null while the mouse is elsewhere. */
class TimelineCursor {
  #now: CursorAt | null = null;
  readonly #listeners = new Set<() => void>();

  /** The place now. */
  get now() { return this.#now; }

  /** Calls fn on every change; returns the call that stops it. */
  subscribe = (fn: () => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; };

  /** Tells the place; the same one again tells nobody. */
  set(at: CursorAt | null) {
    if (at?.beat === this.#now?.beat && at?.trackId === this.#now?.trackId && at?.apart === this.#now?.apart && at?.play === this.#now?.play) return;
    this.#now = at;
    this.#listeners.forEach(fn => fn());
  }
}

/** The one place, as there is one mouse. */
export const timelineCursor = new TimelineCursor();

/** What Space plays while the mouse is over the notes of a clip in the song: from the line on. Undefined elsewhere, where it plays from the playhead. */
export function playsFromLine(at: CursorAt | null = timelineCursor.now): (() => void) | undefined {
  return at?.play && !at.apart ? () => at.play!(at.beat) : undefined;
}

/** The beat of the song where the line shows on the timeline, for what goes there, such as a paste. Undefined without a line. */
export const beatOfLine = (at: CursorAt | null = timelineCursor.now) => (at && !at.apart ? at.beat : undefined);

/** Where something goes that is put at the playhead: exactly there while it stands still, as after a paste it is at the end of a clip that may be off the grid; on the grid while it moves. */
export const placeOfPlayhead = (transport: Pick<Transport, 'playing' | 'position'>, grid: Grid) => (transport.playing ? snapTo(transport.position(), grid) : transport.position());

/** The line. xOf: where a place is in the view, in pixels, or null if it does not show there. */
export function CursorLine({ xOf, className }: { xOf(at: CursorAt): number | null; className: string }) {
  const x = useSyncExternalStore(timelineCursor.subscribe, () => timelineCursor.now && xOf(timelineCursor.now));
  return x === null ? null : <i className={className} style={{ transform: `translateX(${x}px)` }} aria-hidden="true" />;
}

/** What lies over the left side of a view, where the mouse is at no beat. */
const COVERS = '.trk-head,.tl-corner,.roll-keys,.roll-corner';

/** Tells the place as the mouse moves over a view, or the view scrolls under it. placeAt: the place at a screen x, off the grid if free (with Alt). The handlers are for the body of the view, and `scrolled` for what scrolls it. */
export function useTellCursor(placeAt: (x: number, free: boolean) => CursorAt | null) {
  const last = useRef<{ x: number; free: boolean } | null>(null);
  const tell = () => { const at = last.current; timelineCursor.set(at && placeAt(at.x, at.free)); };
  const onPointerMove = (e: React.PointerEvent) => {
    last.current = e.pointerType === 'mouse' && !(e.target as Element).closest(COVERS) ? { x: e.clientX, free: e.altKey } : null;
    tell();
  };
  const onPointerLeave = useCallback(() => { last.current = null; timelineCursor.set(null); }, []);
  useEffect(() => () => { if (last.current) timelineCursor.set(null); }, []);
  return { body: { onPointerMove, onPointerLeave }, scrolled: () => { if (last.current) tell(); } };
}

/** Scrolls the timeline so that the line stays in sight while the mouse is over the editor of a clip. inset: the width of the track headers over its left side; on: whether it may scroll. */
export function useCursorInSight(scroller: RefObject<HTMLElement>, zoom: number, inset: number, on: boolean) {
  useEffect(() => {
    if (!on) return;
    return timelineCursor.subscribe(() => {
      const s = scroller.current, at = timelineCursor.now;
      if (!s || at?.trackId === undefined || at.apart) return;
      const x = at.beat * zoom, left = intoSight(x, x, s.scrollLeft, s.clientWidth - inset);
      const lane = s.querySelector(`[data-track="${at.trackId}"] .tl-lane`)?.getBoundingClientRect(), under = s.querySelector('.tl-ruler')?.getBoundingClientRect().bottom ?? 0;
      const y = lane && lane.top - under + s.scrollTop, top = lane && intoSight(y!, y! + lane.height, s.scrollTop, s.getBoundingClientRect().top + s.clientHeight - under);
      if (left !== undefined || top !== undefined) s.scrollTo({ left: left ?? s.scrollLeft, top: top ?? s.scrollTop });
    });
  }, [scroller, zoom, inset, on]);
}

/** Scrolls the editor of a clip so that the line stays in sight while the mouse is over the timeline. xOf: as for the line; inset: the width of what covers its left side; on: whether it may scroll. */
export function useCursorFollowed(scroller: RefObject<HTMLElement>, xOf: (at: CursorAt) => number | null, inset: number, on: boolean) {
  const now = useRef(xOf);
  useEffect(() => { now.current = xOf; });
  useEffect(() => {
    if (!on) return;
    return timelineCursor.subscribe(() => {
      const s = scroller.current, at = timelineCursor.now, x = at && at.trackId === undefined ? now.current(at) : null;
      const left = s && x !== null ? intoSight(x, x, s.scrollLeft, s.clientWidth - inset) : undefined;
      if (left !== undefined) s!.scrollLeft = left;
    });
  }, [scroller, inset, on]);
}
