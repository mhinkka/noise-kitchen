// Which entry of a menu the arrow keys go to, by where the entries are on screen: up and down from row to row, and left and right inside a row,
// such as one of colours. menuKeys.ts gives them the keyboard.

/** How far apart the middles of two entries in one row may be, in pixels. */
const SAME_ROW = 6;

/** The entry in the next row (step 1) or the one before (−1), round from the end to the start. middles: how far down each entry is. at: the one now, or −1 for none. */
export function nextRow(middles: readonly number[], at: number, step: 1 | -1): number {
  const n = middles.length;
  if (at < 0) return step > 0 ? (n ? 0 : -1) : n - 1;
  for (let i = 1; i < n; i++) {
    const to = (at + step * i + n * i) % n;
    if (Math.abs(middles[to] - middles[at]) >= SAME_ROW) return to;
  }
  return at;
}

/** The entry beside this one in its row, or −1 where there is none. */
export function besideInRow(middles: readonly number[], at: number, step: 1 | -1): number {
  const to = at + step;
  return at >= 0 && to >= 0 && to < middles.length && Math.abs(middles[to] - middles[at]) < SAME_ROW ? to : -1;
}

/** The first entry under a heading in a list that folds, or −1 where nothing shows under it. depths: how deep each entry is, in their order. */
export const firstUnder = (depths: readonly number[], at: number) => (at >= 0 && depths[at + 1] > depths[at] ? at + 1 : -1);

/** The heading an entry is under, or −1. */
export function headingOver(depths: readonly number[], at: number): number {
  for (let i = at - 1; i >= 0; i--) if (depths[i] < depths[at]) return i;
  return -1;
}
