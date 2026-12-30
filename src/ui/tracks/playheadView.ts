// The rules of following the playhead: when the view of a timeline scrolls to it, and where to.

/** How far from the left edge the playhead comes back into view, in pixels. */
const LEAD_IN = 24;

/** What a scroller shows of a timeline: how wide it is (0 while hidden), what covers its left side, and how far it is scrolled, in pixels. */
export interface ShownPart { width: number; inset: number; left: number }

/** The playhead at a frame. at: its beat in the song, by which it has moved or not, as pixels also change with the zoom; seeks: how many times it was put somewhere (Transport.seeks); x: where it is in the view, in pixels from the first beat, or null while it is not here; playing: whether the song plays. */
export interface PlayheadAt { at: number; seeks: number; x: number | null; playing: boolean }

/**
 * Brings the playhead into view whenever it moves: as the song plays, and however it is moved while the song stands still, also to
 * where it is already, as Back to the start does. While it stays where it
 * is, the view can be scrolled away from it. A view that was hidden, as the timeline is by the mixer, goes to it when it is back, if it has moved.
 */
export class PlayheadView {
  /** The playhead when the view last showed. */
  #seen?: Pick<PlayheadAt, 'at' | 'seeks'>;
  /** Whether to go to the playhead at the next frame, also if it has not moved. */
  #wanted = false;

  /** Goes to the playhead at the next frame if it is out of view. */
  show() { this.#wanted = true; }

  /** Where to scroll at a frame, or undefined to stay. */
  frame({ width, inset, left }: ShownPart, { at, seeks, x, playing }: PlayheadAt): number | undefined {
    if (!width) return undefined;
    const follow = playing || this.#wanted || (!!this.#seen && (this.#seen.at !== at || this.#seen.seeks !== seeks));
    this.#seen = { at, seeks };
    this.#wanted = false;
    return !follow || x === null || (x >= left && x <= left + width - inset) ? undefined : Math.max(0, x - LEAD_IN);
  }
}
