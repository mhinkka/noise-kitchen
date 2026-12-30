// Whether what a tooltip is about can be seen, or lies behind something over the page: Present over the whole screen, or a dialog. A tooltip lies over
// everything, so one of something hidden, as after its delay or when the keyboard goes there, would show on top of what hides it.

/** What covers the page. */
const COVERS = '.ly-full,.overlay';

/** Whether an element is behind something that covers the page. at: what is on top at a place in the window. */
export function tipCovered(el: Element, at: (x: number, y: number) => Element | null = (x, y) => document.elementFromPoint(x, y)): boolean {
  if (!document.querySelector(COVERS)) return false;
  const r = el.getBoundingClientRect(), cover = at(r.left + r.width / 2, r.top + r.height / 2)?.closest(COVERS);
  return !!cover && !cover.contains(el);
}
