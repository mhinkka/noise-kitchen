// The instruments that a track can be given in place of its own: all that suit it, and those of the same kind.
import { instrumentCategories, sameCategory } from '../../core/categories';
import { hasNotes } from '../../core/slots';
import { noteRoute, runsOnNotes } from '../../core/songPlayback';
import { isEffectTrack, takesSends } from '../../core/sends';
import type { Track } from '../../core/song';
import type { MenuEntry, MenuItem } from '../menuLists';
import { instrumentChoices, instrumentsToChoose, type InstrumentChoice, type LoadInstrument } from '../presetMenu';

/** All for a track, its own marked. An effect track is offered only instruments that take what others send to it. */
export function choicesFor(t: Track, onLoad: LoadInstrument): InstrumentChoice[] {
  const effect = isEffectTrack(t);
  return instrumentChoices(onLoad, t.instrument).filter(c => !effect || takesSends(c.value));
}

/** The menu entries of those in a category. */
export const entriesIn = (category: string, list: readonly InstrumentChoice[]): MenuEntry[] =>
  instrumentsToChoose(list).where(c => !!c.category && sameCategory(c.category, category)).entries('alike');

/** The categories that any of them is in, in the order of the menus. */
export const categoriesOf = (list: readonly InstrumentChoice[]) => instrumentCategories.order(list.flatMap(c => c.category || []));

/** The menu entries of those in the category of the track's instrument, itself among them; none if it has no category. */
export function alikeEntries({ instrument: { category } }: Track, list: readonly InstrumentChoice[]): MenuEntry[] {
  return category ? entriesIn(category, list) : [];
}

/** Those of them that can take the place of a track's instrument to be compared with it: on a track with notes, only the ones that play them or run on them, as others do not heed the clips. Never one that takes what others send, unless the track has such already: it would turn into an effect track, which is offered nothing else, and there would be no way on. */
export function comparable(t: Track, list: readonly InstrumentChoice[]): readonly InstrumentChoice[] {
  if (isEffectTrack(t)) return list;
  const notes = hasNotes(t);
  return list.filter(c => !takesSends(c.value) && (!notes || noteRoute(c.value).names.length > 0 || runsOnNotes(c.value)));
}

/** Those entries that are instruments, without the headings between them. */
export const instrumentsIn = (entries: readonly MenuEntry[]): MenuItem[] => entries.filter((e): e is MenuItem => !e.kind || e.kind === 'item');
