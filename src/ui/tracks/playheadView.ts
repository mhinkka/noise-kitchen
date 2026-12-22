// The rules of following the playhead: when the view of a timeline scrolls along with it, and where to.

/** How far from the left edge the playhead comes back into view, in pixels. */
const LEAD_IN = 24;

/** What a scroller shows of a timeline: how wide it is (0 while hidden), what covers its left side, and how far it is scrolled, in pixels. */
export interface ShownPart { width: number; inset: number; left: number }

/**
 * Keeps the playhead in view as it leaves at either side, unless it was out of view already when the song began to play. A view that was hidden, as the
 * timeline is by the mixer, goes to the playhead when it is back, if that has moved.
 */
export class PlayheadView {
  #inView = false;
  /** Where the playhead was when the view was hidden, or null while the view shows. */
  #hiddenAt: { x: number | null } | null = null;

  /** Whether to go to the playhead at the next frame, also while nothing plays. */
  #wanted = false;

  /** Goes to the playhead at the next frame if it is out of view, whether the song plays or not. */
  show() { this.#inView = this.#wanted = true; }

  /** Brings the playhead back into view at the next frame the song plays, or with false leaves the view where it is. */
  rejoin(on: boolean) { this.#inView = on; }

  /** Where to scroll at a frame, or undefined to stay. x: where the playhead is, in pixels from the first beat, or null while it is not here. */
  frame({ width, inset, left }: ShownPart, x: number | null, playing: boolean): number | undefined {
    if (!width) { this.#hiddenAt ??= { x }; return undefined; }
    const moved = !!this.#hiddenAt && this.#hiddenAt.x !== x;
    this.#hiddenAt = null;
    if (moved) this.#inView = true;
    if (x === null || (!playing && !moved && !this.#wanted)) return undefined;
    this.#wanted = false;
    const inside = (from: number) => x >= from && x <= from + width - inset;
    const to = this.#inView && !inside(left) ? Math.max(0, x - LEAD_IN) : undefined;
    this.#inView = inside(to ?? left);
    return to;
  }
}
