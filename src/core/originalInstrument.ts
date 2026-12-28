// A track's instrument beside the one it was made from, as saved: which module of the one is which of the other, where that original is found
// in a saved song, and the instrument put back to it. The knobs on the panels mark where they were by this, and Reload instrument uses it.
import { instrumentName } from './instrumentInfo';
import { trackName, type Song, type Track } from './song';
import { isSub } from './subpatch';
import type { SubPath } from './subPath';
import type { ModuleState, Patch } from './types';

/**
 * The modules of an instrument that are still those of its original, by their ids. A module is known by its id, or, as an instrument that was
 * loaded has new ids, by being the first, second and so on of its type.
 */
export function counterparts(now: Patch, was: Patch): Map<string, ModuleState> {
  const out = new Map<string, ModuleState>(), left = new Map(was.modules.map(m => [m.id, m]));
  const pair = (m: ModuleState, w: ModuleState | undefined) => {
    if (w?.type !== m.type) return;
    out.set(m.id, w);
    left.delete(w.id);
  };
  for (const m of now.modules) pair(m, left.get(m.id));
  for (const m of now.modules) if (!out.has(m.id)) pair(m, [...left.values()].find(w => w.type === m.type));
  return out;
}

/** How far an instrument is from another, for telling which of two it was made from: above all by the modules only one of them has, and then by the knobs that differ. */
export function distance(now: Patch, was: Patch): number {
  const pairs = counterparts(now, was);
  let far = 1000 * (now.modules.length + was.modules.length - 2 * pairs.size);
  for (const m of now.modules) {
    const w = pairs.get(m.id);
    if (!w) continue;
    far += Object.keys({ ...m.params, ...w.params }).filter(k => m.params[k] !== w.params[k]).length;
    if (isSub(m) && isSub(w)) far += distance(m.sub.patch, w.sub.patch);
  }
  return far;
}

/** The same for the modules inside the sub-patch that a path leads to; none if the original has no such sub-patch. */
export function counterpartsAt(now: Patch, was: Patch, path: SubPath): Map<string, ModuleState> {
  let a = now, b = was;
  for (const id of path.ids) {
    const inner = a.modules.find(m => m.id === id), other = counterparts(a, b).get(id);
    if (!inner || !other || !isSub(inner) || !isSub(other)) return new Map();
    a = inner.sub.patch;
    b = other.sub.patch;
  }
  return counterparts(a, b);
}

/** The original of an instrument with the lines its knobs follow now: lines belong to the song, and stay as they are. */
export function reloaded(now: Patch, was: Patch): Patch {
  const mine = new Map([...counterparts(now, was)].map(([id, w]) => [w.id, now.modules.find(m => m.id === id)!]));
  return {
    ...was, modules: was.modules.map(({ auto: _auto, ...w }) => {
      const m = mine.get(w.id), lined: ModuleState = m?.auto ? { ...w, auto: m.auto } : w;
      return m && isSub(m) && isSub(lined) ? { ...lined, sub: { ...lined.sub, patch: reloaded(m.sub.patch, lined.sub.patch) } } : lined;
    }),
  };
}

/**
 * The instrument a track had in the song as it was saved, if it is still that one: of the same name, with modules of the same ids, which an
 * instrument loaded since does not have. Tracks can have moved, so of several the one with the track's name counts.
 */
export function originalInSong(track: Track, saved: Song): Patch | undefined {
  const name = instrumentName(track.instrument), ids = new Set(track.instrument.modules.map(m => m.id));
  const same = saved.tracks.filter(t => instrumentName(t.instrument) === name && t.instrument.modules.some(m => ids.has(m.id)));
  return (same.find(t => trackName(t) === trackName(track)) ?? same[0])?.instrument;
}
