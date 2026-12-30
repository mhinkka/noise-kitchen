// How a drum kit is laid out for the hand: which of its drums have a row in the drum editor, and which pads play them (core/padMap.ts). Kept with the instrument (Patch.drums), so that Undo, saving,
// sharing and copying carry it along. It changes nothing that sounds. See decision 169. Pure rules; the panel is ui/roll/drumPicker.tsx.
import { MAX_PITCH } from './scales';
import type { Note } from './song';
import type { DrumLayout, Patch } from './types';

/** Pads beyond this one are not kept. */
const MAX_PADS = 128;

const isPitch = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= MAX_PITCH;
const tidy = (drums: readonly number[]) => [...new Set(drums)].sort((a, b) => a - b);

/** A layout read back from a file, link or storage: drums as whole numbers, each once and from the lowest up, and pads by their places; or undefined for none. */
export function tidyDrumLayout(x: unknown): DrumLayout | undefined {
  const { shown, pads } = (x ?? {}) as Record<keyof DrumLayout, unknown>;
  const drums = Array.isArray(shown) ? tidy(shown.filter(isPitch)) : [];
  const places = pads && typeof pads === 'object' && !Array.isArray(pads)
    ? Object.entries(pads).filter(([place, drum]) => /^\d+$/.test(place) && Number(place) < MAX_PADS && (drum === null || isPitch(drum))) : [];
  const out: DrumLayout = { ...(drums.length ? { shown: drums } : {}), ...(places.length ? { pads: Object.fromEntries(places) } : {}) };
  return Object.keys(out).length ? out : undefined;
}

/** The instrument with a part of its layout changed; a part that is undefined goes. The same instrument if nothing is different. */
export function withLayout(p: Patch, part: DrumLayout): Patch {
  const { drums: old, ...rest } = p, drums = tidyDrumLayout({ ...old, ...part });
  if (JSON.stringify(drums) === JSON.stringify(old)) return p;
  return drums ? { ...rest, drums } : rest;
}

/** The instrument with rows for just these drums, or for the usual ones again without any list. An empty list changes nothing, as a view without rows is of no use. */
export const withShownDrums = (p: Patch, shown?: readonly number[]): Patch => (shown && !shown.length ? p : withLayout(p, { shown: shown && [...shown] }));

/** The instrument with a drum given a row or its row taken away. now: those with one at the moment, which stay chosen, as until then they may be the usual ones. */
export const withDrumShown = (p: Patch, now: readonly number[], drum: number, on: boolean): Patch =>
  withShownDrums(p, on ? [...now, drum] : now.filter(d => d !== drum));

/** Whether an instrument has a drum kit in it, or stands for one. */
const hasKit = (p: Patch): boolean => p.gm === 'drums' || p.modules.some(m => m.type === 'kit' || (!!m.sub && hasKit(m.sub.patch)));

/** An instrument newly chosen: a drum kit without a layout of its own starts with the one given, such as that of all new kits (the setting newDrums). */
export const withStartLayout = (p: Patch, start?: DrumLayout): Patch => (start && !p.drums && hasKit(p) ? { ...p, drums: start } : p);

/** An instrument that takes the place of another: a drum kit without a layout of its own gets that of the one before it, or else that of new kits. */
export const withLayoutOf = (before: Patch, next: Patch, start?: DrumLayout): Patch => withStartLayout(next, before.drums ?? start);

/** An instrument after something was added to it: if that made it a drum kit, it starts as new kits do. */
export const withKitStarted = (before: Patch, after: Patch, start?: DrumLayout): Patch => (hasKit(before) ? after : withStartLayout(after, start));

/** Whether two layouts are the same. */
export const sameLayout = (a?: DrumLayout, b?: DrumLayout): boolean => JSON.stringify(tidyDrumLayout(a)) === JSON.stringify(tidyDrumLayout(b));

/** How many hits each drum has among these notes, from the lowest drum up. */
export function countHits(notes: Iterable<Pick<Note, 'pitch'>>): Map<number, number> {
  const count = new Map<number, number>();
  for (const { pitch } of notes) count.set(pitch, (count.get(pitch) ?? 0) + 1);
  return new Map([...count].sort(([a], [b]) => a - b));
}
