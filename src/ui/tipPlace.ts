// Where a tooltip goes: by its control where it fits whole, and never over the pointer.

/** A rectangle on the page, in pixels from its top left corner. */
export interface Box { left: number; top: number; right: number; bottom: number }
/** Where a tooltip goes, and how high it may be where the whole of it fits nowhere. */
export interface TipPlace { x: number; y: number; maxHeight?: number }
/** What a tooltip is placed by. */
export interface TipSpot {
  /** Its control. */
  control: Box;
  /** The size of the whole tooltip, and of the window. */
  size: { width: number; height: number };
  window: { width: number; height: number };
  /** What the pointer covers, if there is one. */
  pointer?: Box | null;
  /** The side of the control it asks for, as menu entries and chips do: "right" or "left". Otherwise it goes below or above. */
  side?: string;
}

/** The free space kept around a tooltip, in pixels. */
const GAP = 8;
/** The least height worth showing a tooltip in, in pixels. */
const LEAST = 60;

/** Whether two boxes share any place. */
export const overlaps = (a: Box, b: Box) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const grown = (b: Box, by: number): Box => ({ left: b.left - by, top: b.top - by, right: b.right + by, bottom: b.bottom + by });
const around = (a: Box, b: Box): Box => ({ left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) });

/**
 * What a pointer at a point covers. The arrow hangs down to the right of its point, while hands and crosses lie around it; a finger
 * covers more, on all sides.
 */
export const pointerBox = (x: number, y: number, touch: boolean): Box =>
  touch ? grown({ left: x, top: y, right: x, bottom: y }, 24) : { left: x - 10, top: y - 10, right: x + 14, bottom: y + 22 };

/**
 * Places a tooltip: below its control, else above it, else beside it; with a side asked for, beside it first. Where none of these has room
 * for all of it, the same around the pointer alone, over the control. Where even that has not, above or below the pointer, whichever has
 * more room, and no higher than that.
 */
export function placeTip({ control, size, window: win, pointer, side }: TipSpot): TipPlace {
  const { width, height } = size;
  const within = (at: number, length: number, room: number) => Math.max(GAP, Math.min(at, room - length - GAP));
  const near = grown(control, GAP);
  /** What each round keeps free: the control with the pointer on it, then only the pointer. */
  const rounds = pointer ? [overlaps(near, pointer) ? around(near, pointer) : near, pointer] : [near];
  const center = (control.left + control.right - width) / 2;

  for (const [i, free] of rounds.entries()) {
    const x = within(i ? (free.left + free.right - width) / 2 : center, width, win.width);
    const y = within(i ? free.top : control.top, height, win.height);
    const below = { x, y: free.bottom }, above = { x, y: free.top - height };
    const right = { x: free.right, y }, left = { x: free.left - width, y };
    const order = side === 'right' ? [right, left, below, above] : side === 'left' ? [left, right, below, above] : [below, above, right, left];
    const place = order.find(p => {
      const box = { left: p.x, top: p.y, right: p.x + width, bottom: p.y + height };
      return box.left >= GAP && box.top >= GAP && box.right <= win.width - GAP && box.bottom <= win.height - GAP && !(pointer && overlaps(box, pointer));
    });
    if (place) return place;
  }

  const free = rounds[rounds.length - 1], roomBelow = win.height - GAP - free.bottom, roomAbove = free.top - GAP;
  const x = within(center, width, win.width), maxHeight = Math.max(roomBelow, roomAbove);
  // A control as large as the window, reached with the keyboard: there is no pointer to cover
  if (maxHeight < LEAST) return { x, y: within(win.height, height, win.height) };
  return { x, y: roomBelow >= roomAbove ? free.bottom : Math.max(GAP, free.top - height), maxHeight };
}
