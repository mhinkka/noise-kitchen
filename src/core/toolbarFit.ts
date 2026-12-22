// Which items of a toolbar show when there is not room for all of them on one line: those the user pinned first, then the rest by how often they
// are used. The others are still in the toolbar's ⋯ menu, which lists every item (ui/toolbar.tsx).

/** An item as the rule sees it. width: 0 for one that shows nothing now; rank: how often it is used, the least used leaving first; group: items beside each other with the same one stand close together. */
export interface FitItem { id: string; width: number; rank: number; group: string }

/** The room between two items of one group, and between two groups, in pixels. */
export const NEAR = 6, APART = 16;

/** The gap after each item that has another after it, by id. Items that show nothing take no gap. */
export function gapsAfter(items: readonly FitItem[]): Map<string, number> {
  const seen = items.filter(x => x.width > 0);
  return new Map(seen.slice(0, -1).map((x, i) => [x.id, x.group === seen[i + 1].group ? NEAR : APART]));
}

/** How wide items are side by side, with the gaps between them. */
const lineWidth = (items: readonly FitItem[]) =>
  items.reduce((w, x) => w + x.width, 0) + [...gapsAfter(items).values()].reduce((w, g) => w + g, 0);

/**
 * The ids of the items to show in some room, in pixels. Pinned ones always show; wraps tells that they need more than one line. The rest join
 * by rank until one does not fit, so that what leaves the toolbar leaves in the same order at every width.
 */
export function fitItems(items: readonly FitItem[], room: number, pinned: ReadonlySet<string>): { shown: ReadonlySet<string>; wraps: boolean } {
  const shown = new Set(items.filter(x => pinned.has(x.id) || !x.width).map(x => x.id));
  const width = () => lineWidth(items.filter(x => shown.has(x.id)));
  if (width() > room) return { shown, wraps: true };
  for (const x of items.filter(i => !shown.has(i.id)).sort((a, b) => b.rank - a.rank)) {
    shown.add(x.id);
    if (width() > room) { shown.delete(x.id); break; }
  }
  return { shown, wraps: false };
}
