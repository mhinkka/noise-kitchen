// What the timeline and the piano roll share in scrolling: zooming around a place that stays put, following
// the playhead, and growing as it comes to their end.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { Transport } from '../../audio/transport';
import type { Song } from '../../core/song';
import { nearestZoom, timelineBeats, ZOOMS, zoomStep } from '../../core/timeline';
import { useLatest, useRaf } from '../hooks';
import { watchPinch } from '../pinch';
import { PlayheadView } from './playheadView';
import { isDragging } from './pressDrag';

/** How much wheel, in pixels, makes one zoom step: a notch of a mouse wheel, or a short pinch on a trackpad. */
const WHEEL_STEP = 60;

/**
 * Zooming a scroller, with Ctrl or ⌘ and the wheel too, or with two fingers. zoom: pixels per beat; inset: the width of what covers its
 * left side; onZoom: keeps a new zoom; zooms: the steps, if not those of the timeline. Returns a function that zooms a step in (1) or out (−1), keeping the beat at
 * `at` pixels from the left in place.
 */
export function useZoomSteps(scroller: RefObject<HTMLElement>, zoom: number, inset: number, onZoom: (zoom: number) => void, zooms?: readonly number[]) {
  const keep = useRef<{ beat: number; x: number } | null>(null);
  const onZoomRef = useLatest(onZoom);
  const zoomBy = (dir: 1 | -1, at = 0) => {
    keep.current = { beat: (scroller.current!.scrollLeft + at) / zoom, x: at };
    onZoomRef.current(zoomStep(zoom, dir, zooms));
  };
  useLayoutEffect(() => {
    const k = keep.current;
    keep.current = null;
    if (k) scroller.current!.scrollTo({ left: k.beat * zoom - k.x });
  }, [scroller, zoom]);

  // The wheel with Ctrl is also what a trackpad pinch sends; not passive, to keep the page from zooming
  const zoomRef = useLatest(zoomBy), insetRef = useLatest(inset);
  useEffect(() => {
    const s = scroller.current!;
    let sum = 0;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      sum += e.deltaY;
      if (Math.abs(sum) < WHEEL_STEP) return;
      zoomRef.current(sum < 0 ? 1 : -1, Math.max(0, e.clientX - s.getBoundingClientRect().left - insetRef.current));
      sum = 0;
    };
    s.addEventListener('wheel', wheel, { passive: false });
    return () => s.removeEventListener('wheel', wheel);
  }, [scroller, zoomRef, insetRef]);

  // Two fingers: the beat first between them stays between them, so that they also scroll. In steps, as the lines and names of bars are made for those;
  // the zoom there was at first is one more, as an editor may open between two steps, and fingers that only scroll must not change it
  const now = useLatest({ zoom, zooms });
  useEffect(() => {
    const s = scroller.current!, xIn = (x: number) => Math.max(0, x - s.getBoundingClientRect().left - insetRef.current);
    let from = 1, beat = 0;
    return watchPinch(s, {
      begin: middle => {
        if (isDragging()) return false;
        from = now.current.zoom;
        beat = (s.scrollLeft + xIn(middle.x)) / from;
        return true;
      },
      move: (ratio, middle) => {
        const next = nearestZoom(from * ratio, [from, ...(now.current.zooms ?? ZOOMS)]), x = xIn(middle.x);
        if (next === now.current.zoom) { s.scrollLeft = beat * next - x; return; }
        keep.current = { beat, x };
        onZoomRef.current(next);
      },
    });
  }, [scroller, now, insetRef, onZoomRef]);
  return zoomBy;
}

/**
 * Keeps the playhead in view as it moves, by the rules of PlayheadView. Switching it on goes to the playhead at once if it is out of view. While
 * something is dragged the view waits, as the drag scrolls it. xOf: where the playhead is, in pixels from the first beat shown, or null while it is
 * not here; hidden: whether something else shows in the scroller.
 */
export function useFollowPlayhead(scroller: RefObject<HTMLElement>, transport: Transport, inset: number, xOf: () => number | null, on = true, hidden = false) {
  const view = useRef<PlayheadView>();
  view.current ??= new PlayheadView();
  const was = useRef(on);
  useEffect(() => {
    // Only switching it on goes there at once: a view just opened stays where it was left
    if (on && !was.current) view.current!.show();
    was.current = on;
  }, [on]);
  useRaf(() => {
    const s = scroller.current;
    if (!s || !on || isDragging()) return;
    const left = view.current!.frame({ width: hidden ? 0 : s.clientWidth, inset, left: s.scrollLeft }, { at: transport.position(), seeks: transport.seeks, x: xOf(), playing: transport.playing });
    if (left !== undefined) s.scrollTo({ left });
  }, true);
}

/** How many beats a timeline shows (timelineBeats), and more as the playhead comes to its end, as it does while recording on after the song. */
export function useTimelineBeats(transport: Transport, song: Song, fill = 0): number {
  const [reached, setReached] = useState(0);
  const own = timelineBeats(song, fill), beats = reached ? timelineBeats(song, fill, reached) : own;
  useRaf(() => {
    const at = transport.position(), near = song.beatsPerBar;
    if (at > beats - near) setReached(at); else if (reached && at < own - near) setReached(0);
  }, true);
  return beats;
}
