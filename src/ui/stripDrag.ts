// Dragging a NEW ROW strip over the empty end of a row: measures the rack, for the rule in core/rackRows.ts.
import { dropStrip } from '../core/rackRows';

/**
 * The order of the modules with the strip at (x, y), in screen pixels, where no module is. Modules of the next rows
 * move up into the gap before the strip once it is wide enough for them. Away from any row, the order stays as it is.
 */
export function stripOrder(rack: HTMLElement, order: readonly string[], strip: string, x: number, y: number, isBreak: (id: string) => boolean): readonly string[] {
  const box = rack.getBoundingClientRect(), zoom = box.width / rack.offsetWidth || 1, pad = getComputedStyle(rack);
  const rects = new Map([...rack.querySelectorAll<HTMLElement>('[data-mod]')].map(el => [el.dataset.mod!, el.getBoundingClientRect()]));
  // The last module of the row at that height
  let last: string | undefined, end = -Infinity;
  for (const id of order) {
    const r = rects.get(id);
    if (id !== strip && r && y >= r.top && y <= r.bottom && r.right > end) { last = id; end = r.right; }
  }
  let at: number;
  if (last) {
    if (x < end || isBreak(last)) return order; // a row ends with one strip only
    at = order.filter(id => id !== strip).indexOf(last) + 1;
  } else {
    // A strip after a strip has a row to itself, with room from the row's start
    const slot = rack.querySelector<HTMLElement>(`[data-mod="${strip}"]`), top = box.top + (slot?.offsetTop ?? 0) * zoom;
    if (!slot || y < top || y > top + slot.offsetHeight * zoom) return order;
    at = order.indexOf(strip);
    end = box.left + parseFloat(pad.paddingLeft) * zoom;
  }
  // No further than where the rack itself would wrap the row
  const edge = box.right - parseFloat(pad.paddingRight) * zoom;
  return dropStrip(order, strip, at, Math.min(x, edge) - end + 0.5, id => rects.get(id)?.width ?? Infinity, isBreak); // half a pixel for rounding
}
