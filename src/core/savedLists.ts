// Two copies of a list of saved things made into one, so that nothing saved is lost: what is kept in IndexedDB, and what a version of the app
// from before that, or a moment when IndexedDB did not work, left in localStorage (see ui/savedLists.ts).

/** A thing in a stored list, as far as is asked here. type: of a module preset, whose names are its type's own. */
interface Stored { name?: unknown; type?: unknown; saved?: unknown }

const listOf = (text: string): (Stored | null)[] | undefined => {
  try { const x: unknown = JSON.parse(text); return Array.isArray(x) ? x : undefined; } catch { return undefined; }
};
const idOf = (x: Stored | null) => JSON.stringify([x?.type ?? null, x?.name ?? x]);
const timeOf = (x: Stored | null) => String(x?.saved ?? '');

/** The stored text of a list with everything from both. Of two of the same name the one saved last stays; what only `other` has comes first, as new things do. A damaged text counts as nothing. */
export function mergedLists(kept: string, other: string): string {
  const a = listOf(kept), b = listOf(other);
  if (!a || !b) return a ? kept : other;
  const there = new Map(b.map(x => [idOf(x), x])), mine = new Set(a.map(idOf));
  const all = [...b.filter(x => !mine.has(idOf(x))), ...a.map(x => { const y = there.get(idOf(x)); return y && timeOf(y) > timeOf(x) ? y : x; })];
  return JSON.stringify(all);
}
