// Rules for NEW ROW strips in the rack: where one lands when it is dragged into the empty space at the end of a row.

/**
 * The order of the modules with the strip `strip` dropped in the empty end of a row. at: its place among the others
 * there, so right after the row's last module; room: how far right of that it is. The modules after it that fit in that
 * room move up into it, and the strip goes after them. widthOf: a module's width, in the unit of room; isBreak: whether
 * a module is a strip too, as what comes after one stays on its own row.
 */
export function dropStrip(order: readonly string[], strip: string, at: number, room: number,
  widthOf: (id: string) => number, isBreak: (id: string) => boolean): string[] {
  const rest = order.filter(id => id !== strip);
  for (let left = room; at < rest.length && !isBreak(rest[at]); at++) {
    left -= widthOf(rest[at]);
    if (left < 0) break;
  }
  return [...rest.slice(0, at), strip, ...rest.slice(at)];
}
