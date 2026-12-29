// The list of samples in the samples window: what a sample is known by there, which are shown, in what order, and which are chosen by a
// press. Pure rules; ui/samples/ shows them.
import { sameCategory } from './categories';

/** A sample as lists show it. secs and size are missing while they are not known, category for one in none, added for one kept before that was noted. */
export interface SampleRow { id: string; name: string; builtin: boolean; category?: string; added?: number; secs?: number; size?: number }

/** Longest name of a sample, in characters. */
export const MAX_SAMPLE_NAME = 60;
/** A sample's name tidied; empty if nothing is left. */
export const tidySampleName = (name: string) => name.trim().slice(0, MAX_SAMPLE_NAME).trim();

/** What the window shows: all samples, those in no category, the app's own, or those of a category. */
export type SampleShelf = 'all' | 'none' | 'builtin' | { category: string };

/** Whether a sample is among those shown. */
export function onShelf(s: SampleRow, shelf: SampleShelf): boolean {
  if (shelf === 'all') return true;
  if (shelf === 'builtin') return s.builtin;
  if (shelf === 'none') return !s.builtin && !s.category;
  return !!s.category && sameCategory(s.category, shelf.category);
}

/** The ids of the samples nothing uses. The app's own are never among them, as they cannot be deleted. uses: how many places use a sample. */
export const unusedOf = (rows: readonly SampleRow[], uses: (id: string) => number) => rows.filter(r => !r.builtin && !uses(r.id)).map(r => r.id);
/** Those of them that are in no category, which are all that "Delete unused" deletes: whoever sorted a sample into one wants to keep it. */
export const looseUnusedOf = (rows: readonly SampleRow[], uses: (id: string) => number) => unusedOf(rows.filter(r => !r.category), uses);

/** Whether every word typed is somewhere in the name. */
export const nameHas = (name: string, query: string) => query.toLowerCase().split(/\s+/).every(w => name.toLowerCase().includes(w));

/** What the list can be sorted by. */
export type SampleOrder = 'name' | 'secs' | 'size' | 'added' | 'uses';

const byName = (a: SampleRow, b: SampleRow) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });

/** The samples sorted, those that are equal by name; what is not known comes last either way. uses: how many places use a sample. */
export function sortSamples(rows: readonly SampleRow[], by: SampleOrder, down: boolean, uses: (id: string) => number): SampleRow[] {
  const sign = down ? -1 : 1, value = (s: SampleRow) => (by === 'uses' ? uses(s.id) : by === 'name' ? undefined : s[by]);
  return [...rows].sort((a, b) => {
    if (by === 'name') return sign * byName(a, b);
    const x = value(a), y = value(b);
    if (x === undefined || y === undefined) return Number(x === undefined) - Number(y === undefined) || byName(a, b);
    return sign * (x - y) || byName(a, b);
  });
}

/** How a press chooses: that one only, that one more or less (Ctrl, or its box), or all from the last one pressed to it (Shift). */
export type PickWay = 'only' | 'toggle' | 'range';

/** The samples chosen after a press on one. shown: the ids in the list, in order; last: the one pressed before. */
export function pickSamples(shown: readonly string[], chosen: ReadonlySet<string>, last: string | undefined, id: string, way: PickWay): Set<string> {
  if (way === 'only') return new Set([id]);
  if (way === 'range') {
    const a = last === undefined ? -1 : shown.indexOf(last), b = shown.indexOf(id);
    return a < 0 ? new Set([id]) : new Set([...chosen, ...shown.slice(Math.min(a, b), Math.max(a, b) + 1)]);
  }
  const next = new Set(chosen);
  if (!next.delete(id)) next.add(id);
  return next;
}
