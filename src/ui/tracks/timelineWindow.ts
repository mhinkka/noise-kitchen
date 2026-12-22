// Which part of the song the tracks view shows now, for the marks in the toolbar's progress bar (an Observer store): the timeline tells it as
// it scrolls, zooms or changes its size, so that the toolbar need not measure the page at every frame. The bar can move the view through it too.
import { useEffect, useSyncExternalStore, type RefObject } from 'react';

/** A stretch of the song, in beats. */
export interface BeatStretch { from: number; to: number }

/** The stretch on screen, or null while no timeline shows. */
export class TimelineWindow {
  #now: BeatStretch | null = null;
  #scroll: ((from: number) => void) | null = null;
  readonly #listeners = new Set<() => void>();

  /** The stretch now. */
  get now() { return this.#now; }

  /** Calls fn on every change; returns the call that stops it. */
  subscribe = (fn: () => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; };

  /** Says how the timeline on screen is scrolled to begin at a beat; null once it is gone. */
  movedBy(scroll: ((from: number) => void) | null) { this.#scroll = scroll; }

  /** Moves the view so that a beat is in its middle, or as near as the start of the song lets it. */
  centre(beat: number) {
    if (this.#now) this.#scroll?.(Math.max(0, beat - (this.#now.to - this.#now.from) / 2));
  }

  /** Tells the stretch on screen; the same one again tells nobody. */
  set(s: BeatStretch | null) {
    if (s?.from === this.#now?.from && s?.to === this.#now?.to) return;
    this.#now = s;
    this.#listeners.forEach(fn => fn());
  }
}

/** The tracks view's one window on the song. */
export const timelineWindow = new TimelineWindow();

/** The stretch of the song on screen, redrawn when it changes. */
export const useTimelineWindow = () => useSyncExternalStore(timelineWindow.subscribe, () => timelineWindow.now);

/** Tells what a timeline shows. zoom: pixels per beat; room: the width its beats have, in pixels; on: whether it is on screen. */
export function useTellWindow(scroller: RefObject<HTMLElement>, zoom: number, room: number, on: boolean) {
  useEffect(() => {
    const s = scroller.current;
    if (!s || !on || room <= 0) { timelineWindow.set(null); return; }
    const tell = () => timelineWindow.set({ from: s.scrollLeft / zoom, to: (s.scrollLeft + room) / zoom });
    tell();
    timelineWindow.movedBy(from => s.scrollTo({ left: from * zoom }));
    s.addEventListener('scroll', tell, { passive: true });
    return () => { s.removeEventListener('scroll', tell); timelineWindow.movedBy(null); timelineWindow.set(null); };
  }, [scroller, zoom, room, on]);
}
