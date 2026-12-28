// Gives a track the previous or the next instrument of the same kind, from the arrows beside its name or with the keys , and . for the track on
// show; with Shift the keys go to the previous or the next category. Steps in a row are one step of Undo. The rules are in core/instrumentTour.ts; see decision 195.
import { useCallback, useEffect, useState } from 'react';
import { asChosen } from '../core/instrumentInfo';
import { InstrumentTour, type TourStop } from '../core/instrumentTour';
import { freshIds } from '../core/patch';
import { swapInstrument, type Song } from '../core/song';
import { useLatest } from './hooks';
import { getSettings } from './settings';
import { categoriesOf, choicesFor, comparable, entriesIn, instrumentsIn } from './tracks/instrumentsAlike';
import { instrumentStep } from './tracks/stepKeys';
import type { History } from './useHistory';

/** What steps in a row are called in the undo list. */
const LABEL = 'Tried other instruments';

/** Steps a track on: by an instrument, or across to another category. */
export type StepInstrument = (id: string, by: 1 | -1, across?: boolean) => void;

/** Where keys are typed, or mean something else. */
const TAKES_KEYS = 'input:not([type=range]),textarea,select,[contenteditable=true],[role=dialog],[role=menu],.modmenu,.pm-over';

/** Returns what steps a track on. shownId: the track on show; onSwapped: called for a track that got another instrument; flash: shows a message. */
export function useInstrumentSteps({ history, shownId, onSwapped, flash }: { history: History<Song>; shownId: string; onSwapped(id: string): void; flash(msg: string): void }): StepInstrument {
  const [tour] = useState(() => new InstrumentTour()), latest = useLatest({ history, shownId, onSwapped, flash });
  const step = useCallback<StepInstrument>((id, by, across) => {
    const { history: { value: song, set, change, undoLabel }, onSwapped: swapped, flash: say } = latest.current, t = song.tracks.find(x => x.id === id);
    if (!t || t.isGroup) return;
    const { category } = t.instrument;
    if (!category && !across) { say('This instrument has no category. Choose one in Instrument properties, to go through others like it.'); return; }
    /** What an entry of the list would load, caught as it is chosen. */
    let given: Parameters<Parameters<typeof choicesFor>[1]> | undefined;
    const list = comparable(t, choicesFor(t, (...x) => { given = x; })), entries = (c: string) => instrumentsIn(entriesIn(c, list));
    const stops = (c: string) => entries(c).map((e): TourStop => ({ key: e.key, name: String(e.label), make: () => { e.onSelect(); const [p, name, info] = given!; return asChosen(freshIds(p), name, info); } }));
    const to = tour.step(id, t.instrument, { order: categoriesOf(list), stops }, category && entries(category).find(e => e.cur)?.key, by, across);
    if (!to) { say(across ? 'There is no other category to go to.' : `There is no other instrument in ${category}.`); return; }
    const next = swapInstrument(song, id, to.instrument, getSettings().newDrums);
    tour.landed(next.tracks.find(x => x.id === id)!.instrument);
    if (!to.first && undoLabel === LABEL) set(next); else change(() => next, LABEL);
    swapped(id);
    say(`“${to.name}”: ${to.place} of ${to.of} in ${to.category || 'no category'}`);
  }, [tour, latest]);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const to = instrumentStep(e);
      if (!to || e.repeat || e.defaultPrevented || getSettings().present || (e.target as Element | null)?.closest?.(TAKES_KEYS)) return;
      e.preventDefault();
      step(latest.current.shownId, to.by, to.across);
    };
    addEventListener('keydown', down);
    return () => removeEventListener('keydown', down);
  }, [step, latest]);
  return step;
}
