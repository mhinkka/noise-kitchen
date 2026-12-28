// Keeps what a change left as it was the very same object, for changes that build a value anew, such as an edit that is tidied up afterwards.
// Undo keeps up to 200 songs: sharing all that is alike, they take little more than one; as copies they take hundreds of megabytes. Views that
// go by whether an object is still the same one are spared their work too. See decision 184.

/** The id of a part of a list that has one, such as a track, a clip or a module. */
const idOf = (x: unknown): unknown => (x && typeof x === 'object' && 'id' in x ? x.id : undefined);

/** A list with its parts shared: those with an id with the part of that id, and one without ids only as a whole, as equal parts of it, such as two notes, must stay two. */
function sharedList(before: readonly unknown[], after: readonly unknown[]): readonly unknown[] {
  const known = after.length > 0 && after.every(x => idOf(x) !== undefined), byId = known ? new Map(before.map(x => [idOf(x), x])) : undefined;
  const out = after.map((x, i) => shared(byId ? byId.get(idOf(x)) : before[i], x));
  if (out.length === before.length && out.every((x, i) => x === before[i])) return before;
  return known ? out : after;
}

/** The value after a change, made of the parts of the one before it wherever they are alike. Both are plain data, as in JSON, and neither is changed. */
export function shared<T>(before: unknown, after: T): T {
  if (before === after || !before || !after || typeof before !== 'object' || typeof after !== 'object' || Array.isArray(before) !== Array.isArray(after)) return after;
  if (Array.isArray(after)) return sharedList(before as unknown[], after) as T;
  const was = before as Record<string, unknown>, keys = Object.keys(after), out: Record<string, unknown> = {};
  let same = keys.length === Object.keys(was).length;
  for (const k of keys) {
    out[k] = shared(was[k], (after as Record<string, unknown>)[k]);
    same &&= k in was && out[k] === was[k];
  }
  return (same ? before : out) as T;
}
