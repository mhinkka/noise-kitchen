// Paths into sub-patches. The rack can show the inside of a sub-patch, and of one inside that, and so
// on: a SubPath names the sub-patches to go through from the rack, outermost first. It finds the patch
// it leads to, and writes edits made there back into the whole patch, keeping every sub-patch on the
// way consistent with what is now inside it.
import { isSub, pruneSub } from './subpatch';
import type { End, Patch } from './types';

/** An immutable path from the rack into nested sub-patches. */
export class SubPath {
  /** The rack itself. */
  static readonly ROOT = new SubPath([]);

  private constructor(
    /** The ids of the sub-patches to go through, outermost first. */
    readonly ids: readonly string[],
  ) {}

  /** A path through the given sub-patch ids, outermost first. */
  static of(ids: readonly string[]): SubPath {
    return ids.length ? new SubPath([...ids]) : SubPath.ROOT;
  }

  /** How many sub-patches deep it leads: 0 for the rack. */
  get depth() { return this.ids.length; }
  get isRoot() { return this.ids.length === 0; }
  /** The innermost sub-patch's id, or undefined at the rack. */
  get last(): string | undefined { return this.ids[this.ids.length - 1]; }

  /** The path into sub-patch id inside this one. */
  child(id: string) { return SubPath.of([...this.ids, id]); }
  /** The path to the first n levels (0 is the rack). */
  take(n: number) { return n >= this.depth ? this : SubPath.of(this.ids.slice(0, n)); }
  /** The path one level out. */
  parent() { return this.take(this.depth - 1); }
  equals(o: SubPath) { return o.ids.length === this.ids.length && o.ids.every((id, i) => id === this.ids[i]); }

  /** What flatten puts before the ids of the modules at this path, such as "s1/s2/": the audio engine knows them by that. */
  get prefix() { return this.ids.map(id => id + '/').join(''); }

  /** The patch inside the innermost sub-patch, or null if the path no longer leads to one. */
  in(root: Patch): Patch | null {
    let p = root;
    for (const id of this.ids) {
      const m = p.modules.find(x => x.id === id);
      if (!m || !isSub(m)) return null;
      p = m.sub.patch;
    }
    return p;
  }

  /** As much of this path as still leads into sub-patches (an undo may have removed one): itself if all of it does. */
  validIn(root: Patch): SubPath {
    let p = root, n = 0;
    for (const id of this.ids) {
      const m = p.modules.find(x => x.id === id);
      if (!m || !isSub(m)) break;
      p = m.sub.patch;
      n++;
    }
    return this.take(n);
  }

  /**
   * The root patch with the patch at this path replaced by fn(it), each sub-patch on the way kept
   * consistent with what is now inside it (see pruneSub). Returns root itself if the path no longer
   * leads into sub-patches, or if fn changed nothing.
   */
  update(root: Patch, fn: (p: Patch) => Patch): Patch {
    return SubPath.updateIn(root, this.ids, fn);
  }

  private static updateIn(p: Patch, ids: readonly string[], fn: (p: Patch) => Patch): Patch {
    if (!ids.length) return fn(p);
    const m = p.modules.find(x => x.id === ids[0]);
    if (!m || !isSub(m)) return p;
    const inner = SubPath.updateIn(m.sub.patch, ids.slice(1), fn);
    if (inner === m.sub.patch) return p;
    const next = { ...p, modules: p.modules.map(x => (x === m ? { ...m, sub: { ...m.sub, patch: inner } } : x)) };
    return pruneSub(next, m.id);
  }

  /**
   * Seen from inside the innermost sub-patch: which jacks of each inner module are the sub-patch's own,
   * keyed by module id, then "port:i" or "port:o", with the sub-patch jack's label. Empty at the rack.
   */
  boundary(root: Patch): Map<string, Record<string, string>> {
    const out = new Map<string, Record<string, string>>();
    const m = this.isRoot ? undefined : this.parent().in(root)?.modules.find(x => x.id === this.last);
    if (!m || !isSub(m)) return out;
    const mark = (e: End, dir: 'i' | 'o', label: string) => out.set(e.m, { ...out.get(e.m), [`${e.p}:${dir}`]: label });
    for (const x of m.sub.ins) for (const e of x.ends) mark(e, 'i', x.label);
    for (const x of m.sub.outs) if (x.ends[0]) mark(x.ends[0], 'o', x.label);
    return out;
  }

  /** The names of the sub-patches along the path, outermost first. */
  names(root: Patch): string[] {
    return this.ids.map((id, i) => this.take(i).in(root)?.modules.find(m => m.id === id)?.sub?.name ?? '?');
  }
}

/** Every level of the patch, the rack first, each with the path into it. */
export function levels(root: Patch, path: SubPath = SubPath.ROOT): { patch: Patch; path: SubPath }[] {
  return [{ patch: root, path }, ...root.modules.filter(isSub).flatMap(m => levels(m.sub.patch, path.child(m.id)))];
}

/** The patch with fn applied to every level, innermost first. */
export function mapLevels(root: Patch, fn: (p: Patch, path: SubPath) => Patch, path: SubPath = SubPath.ROOT): Patch {
  const modules = root.modules.map(m => (isSub(m) ? { ...m, sub: { ...m.sub, patch: mapLevels(m.sub.patch, fn, path.child(m.id)) } } : m));
  return fn({ ...root, modules }, path);
}
