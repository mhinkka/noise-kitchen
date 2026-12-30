// Where the user has put the help window, and how large it is: kept while it is closed, and over a reload of the page. Dragging its header
// (dialogDrag.ts) and its corner (dialogResize.tsx) write both into its style, where they are read from.
import { clampDialogOffset, offsetOf } from './dialogDrag';
import { viewMemory, type ViewMemory } from './viewMemory';

/** How far it was moved from where it opens at first, its size, if it was given one, and the size of the page's window then. */
export interface Placed { x: number; y: number; w?: number; h?: number; win?: string }

/** How much of the page's window it leaves free beside it, in pixels. */
const FREE = 16;

/** What was left, if it can be used. */
export function placedFrom(left: unknown): Placed | null {
  const { x, y, w, h, win } = (left ?? {}) as Partial<Placed>, size = (v: unknown) => (typeof v === 'number' && v > 0 && v < 1e5 ? v : undefined);
  return Number.isFinite(x) && Number.isFinite(y) ? { x: x!, y: y!, w: size(w), h: size(h), win: typeof win === 'string' ? win : undefined } : null;
}

/** How far to move a box along one side so that all of it is in the window, or its start if it is too large. */
export const intoView = (start: number, size: number, room: number) => Math.max(0, Math.min(start, room - size)) - start;

const winSize = () => `${innerWidth} ${innerHeight}`;

/** Keeps the place. */
export class HelpPlace {
  #kept: Placed | null;
  #el: HTMLElement | null = null;

  constructor(memory: Pick<ViewMemory, 'take' | 'watch'>) {
    this.#kept = placedFrom(memory.take('help:place'));
    memory.watch('help:place', () => (this.#el ? this.#read(this.#el) : this.#kept));
  }

  /** Puts the window where it was, and keeps it within reach as the page's window changes. Returns a function for when it closes. */
  readonly hold = (el: HTMLElement) => {
    this.#el = el;
    const { style } = el, k = this.#kept;
    if (k) Object.assign(style, { translate: `${k.x}px ${k.y}px`, ...(k.w && k.h ? { width: `${k.w}px`, height: `${k.h}px`, maxWidth: 'none', maxHeight: 'none' } : {}) });
    // Whole in a window of another size; in the same one it stays where it was dragged, also partly outside
    const fit = (whole: boolean) => {
      for (const [side, room] of [['width', innerWidth], ['height', innerHeight]] as const) if (parseFloat(style[side]) > room - FREE) style[side] = `${room - FREE}px`;
      const o = offsetOf(el), r = el.getBoundingClientRect();
      const p = whole ? { x: o.x + intoView(r.left, r.width, innerWidth), y: o.y + intoView(r.top, r.height, innerHeight) } : clampDialogOffset(r, o.x, o.y, 0, 0, { width: innerWidth, height: innerHeight });
      if (p.x !== o.x || p.y !== o.y) style.translate = `${p.x}px ${p.y}px`;
    };
    fit(!!k && k.win !== winSize());
    const resized = () => fit(true);
    addEventListener('resize', resized);
    return () => { removeEventListener('resize', resized); this.#kept = this.#read(el); if (this.#el === el) this.#el = null; };
  };

  #read({ style }: HTMLElement): Placed {
    return { ...offsetOf({ style } as HTMLElement), w: parseFloat(style.width) || undefined, h: parseFloat(style.height) || undefined, win: winSize() };
  }
}

/** The place of the app's one help window. */
export const helpPlace = new HelpPlace(viewMemory);
