// Two fingers on a view zoom it, instead of the whole page. The rack, the timeline, the piano roll and the recording editor share it; each says what a
// pinch does there.

/** A point on the screen. */
interface Point { x: number; y: number }

/** What a pinch does in a view. */
export interface PinchHandlers {
  /** Two fingers went down, with this point between them. Returns whether they are a pinch. first: what each of them touched. */
  begin(middle: Point, touched: readonly (Element | null)[]): boolean;
  /** They moved: how much further apart they are than at first, and the point between them now. At most once a frame. */
  move(ratio: number, middle: Point): void;
}

/** Watches a view for pinches. Returns a function that stops it. */
export function watchPinch(view: HTMLElement, h: PinchHandlers): () => void {
  let from = 0, frame = 0, pending: { ratio: number; middle: Point } | null = null;
  const two = ([a, b]: TouchList | Touch[]) => ({ apart: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)), middle: { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 } });
  const start = (e: TouchEvent) => {
    from = 0;
    if (e.touches.length !== 2) return;
    const { apart, middle } = two(e.touches);
    if (h.begin(middle, [...e.touches].map(t => t.target as Element | null))) from = apart;
  };
  const move = (e: TouchEvent) => {
    if (!from || e.touches.length !== 2) return;
    if (e.cancelable) e.preventDefault();
    const { apart, middle } = two(e.touches);
    pending = { ratio: apart / from, middle };
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; if (pending) h.move(pending.ratio, pending.middle); pending = null; });
  };
  const end = (e: TouchEvent) => { if (e.touches.length < 2) from = 0; };
  // Safari's own pinch gesture would zoom the whole page
  const gesture = (e: Event) => { if (from) e.preventDefault(); };
  view.addEventListener('touchstart', start, { passive: true });
  view.addEventListener('touchmove', move, { passive: false });
  view.addEventListener('touchend', end);
  view.addEventListener('touchcancel', end);
  view.addEventListener('gesturestart', gesture);
  view.addEventListener('gesturechange', gesture);
  return () => {
    cancelAnimationFrame(frame);
    view.removeEventListener('touchstart', start);
    view.removeEventListener('touchmove', move);
    view.removeEventListener('touchend', end);
    view.removeEventListener('touchcancel', end);
    view.removeEventListener('gesturestart', gesture);
    view.removeEventListener('gesturechange', gesture);
  };
}
