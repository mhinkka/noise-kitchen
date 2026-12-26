// The order of the entries of a context menu: those that copy, cut, paste, duplicate, remove and select all always come first, as one group, so that they are
// found at the same place in every menu. ModuleMenu applies this to all menus; a menu only has to call these entries by the names below.
import type { ModMenuItem } from './moduleMenu';

/** The entries of the first group, by what they do (`act`), in their order: each beside its variants. */
const FIRST: readonly string[] = [
  'copy', 'cut',
  'paste', 'pastelinked', 'pastec',
  'dup', 'duplinked', 'dupc',
  // Points of a line before the line itself, and the name of a section before all of it
  'points', 'remove', 'delete',
  'all',
];
const isFirst = (it: ModMenuItem) => FIRST.includes(it.act);

/** The entries in two parts: the first group, and the rest in the groups they were in. A group that is left with nothing goes, with its line. */
export function editsFirst(items: readonly ModMenuItem[]): { edits: ModMenuItem[]; rest: ModMenuItem[] } {
  const edits = items.filter(isFirst).sort((a, b) => FIRST.indexOf(a.act) - FIRST.indexOf(b.act)).map(it => ({ ...it, sep: false }));
  if (!edits.length) return { edits, rest: [...items] };
  const rest: ModMenuItem[] = [];
  let line = false;
  for (const it of items) {
    line ||= !!it.sep;
    if (isFirst(it)) continue;
    rest.push({ ...it, sep: line });
    line = false;
  }
  return { edits, rest };
}
