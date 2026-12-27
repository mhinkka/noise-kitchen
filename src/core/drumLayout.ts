// How a drum kit is laid out for the hand: which of its drums have a row in the drum view. Kept with the instrument (Patch.drums), so that Undo, saving,
// sharing and copying carry it along. It changes nothing that sounds. See decision 169. Pure rules; the panel is ui/roll/drumPicker.tsx.
import { MAX_PITCH } from './scales';
import type { Note } from './song';
import type { DrumLayout, Patch } from './types';

/** A layout read back from a file, link or storage: drums as whole numbers, each once and from the lowest up, or undefined for none. */
export function tidyDrumLayout(x: unknown): DrumLayout | undefined {
  const shown = (x as DrumLayout | null | undefined)?.shown;
  if (!Array.isArray(shown)) return undefined;
  const drums = tidy(shown.filter(p => Number.isInteger(p) && p >= 0 && p <= MAX_PITCH));
  return drums.length ? { shown: drums } : undefined;
}

const tidy = (drums: readonly number[]) => [...new Set(drums)].sort((a, b) => a - b);

/** The instrument with rows for just these drums, or for the usual ones again without any list. An empty list changes nothing, as a view without rows is of no use, nor does the same list again. */
export function withShownDrums(p: Patch, shown?: readonly number[]): Patch {
  if (shown) {
    const next = tidy(shown);
    return next.length && next.join() !== p.drums?.shown?.join() ? { ...p, drums: { ...p.drums, shown: next } } : p;
  }
  if (!p.drums?.shown) return p;
  const { drums, ...rest } = p, { shown: _, ...others } = drums;
  return Object.keys(others).length ? { ...rest, drums: others } : rest;
}

/** The instrument with a drum given a row or its row taken away. now: those with one at the moment, which stay chosen, as until then they may be the usual ones. */
export const withDrumShown = (p: Patch, now: readonly number[], drum: number, on: boolean): Patch =>
  withShownDrums(p, on ? [...now, drum] : now.filter(d => d !== drum));

/** Whether an instrument has a drum kit in it, or stands for one. */
const hasKit = (p: Patch): boolean => p.gm === 'drums' || p.modules.some(m => m.type === 'kit' || (!!m.sub && hasKit(m.sub.patch)));

/** An instrument that takes the place of another: a drum kit without a layout of its own gets that of the one before it. */
export const withLayoutOf = (before: Patch, next: Patch): Patch => (before.drums && !next.drums && hasKit(next) ? { ...next, drums: before.drums } : next);

/** How many hits each drum has among these notes, from the lowest drum up. */
export function countHits(notes: Iterable<Pick<Note, 'pitch'>>): Map<number, number> {
  const count = new Map<number, number>();
  for (const { pitch } of notes) count.set(pitch, (count.get(pitch) ?? 0) + 1);
  return new Map([...count].sort(([a], [b]) => a - b));
}
