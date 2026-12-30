// The stretches of the song that are selected, for the status bar (Observer stores, as timelineCursor.ts is for the mouse): that of the clips on the tracks,
// and that in an editor or in the rows of the takes: notes, a part of a recording or of a take, or the beats chosen on the ruler. Whoever selects something
// tells it here, also while it is being drawn, so that the bar need not know what is open.
import { useEffect, useId, useSyncExternalStore } from 'react';
import type { Stretch } from '../../core/songStatus';

/** What is selected: its stretch of the song, and of how many things it is, where that is told. */
export interface Selected extends Stretch { count?: number }

/** What each place that can select something has selected. The one that changed last counts. */
export class SelectedStretch {
  readonly #told = new Map<string, Selected>();
  readonly #listeners = new Set<() => void>();
  #now: Selected | null = null;

  /** The stretch selected last, of those that still are; null without any. */
  get now() { return this.#now; }

  /** Calls fn on every change; returns the call that stops it. */
  subscribe = (fn: () => void) => { this.#listeners.add(fn); return () => { this.#listeners.delete(fn); }; };

  /** Tells what is selected at a place; null for nothing, also once the place is gone. */
  tell(place: string, to: Selected | null) {
    this.#told.delete(place);
    if (to) this.#told.set(place, to);
    const next = [...this.#told.values()].pop() ?? null;
    if (next === this.#now) return;
    this.#now = next;
    this.#listeners.forEach(fn => fn());
  }
}

/** The clips selected on the tracks, and what is selected in an editor or in a take. */
export const clipsSelected = new SelectedStretch(), partSelected = new SelectedStretch();

/** What is selected, redrawn when it changes. */
export const useSelected = (of: SelectedStretch) => useSyncExternalStore(of.subscribe, () => of.now);

/** Tells what is selected in a view for as long as it is there. Nothing for a clip of the grid to launch, which is at no place of the song. */
export function useTellSelected(of: SelectedStretch, selected: Selected | null | undefined) {
  const place = useId(), from = selected?.from, to = selected?.to, count = selected?.count;
  useEffect(() => { of.tell(place, from === undefined || to === undefined ? null : { from, to, count }); }, [of, place, from, to, count]);
  useEffect(() => () => of.tell(place, null), [of, place]);
}
