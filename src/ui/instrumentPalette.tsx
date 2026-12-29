// The Add track palette at the left of the tracks: the instruments a new track can play, your favourites and the recently
// added first, then your own, each under a heading, and under Presets all of them by category.
import { memo, useMemo } from 'react';
import type { ShortlistKey } from '../core/moduleFavourites';
import { instrumentCategoryStore } from './categoryStore';
import type { MenuEntry } from './menuLists';
import { instrumentShortlists } from './instrumentFavouriteStore';
import { Palette } from './palette';
import { instrumentChoices, instrumentsToChoose, type LoadInstrument } from './presetMenu';
import { useSavedVersion } from './savedChanges';
import { setSettings, useSettings } from './settings';
import { newEntries } from './templates/templateMenu';
import { shortlistEntries, starOf, useRecent } from './shortlists';

/**
 * The palette. onAdd adds a track with a copy of the instrument chosen, or with the rack of a template, which has no name.
 * inSong: the names of the instruments the tracks play, one on each line, so that it changes only when they do.
 */
export const InstrumentPalette = memo(function InstrumentPalette({ inSong, onAdd }: { inSong: string; onAdd: LoadInstrument }) {
  const { showInstruments: open, rackTemplate } = useSettings();
  const version = useSavedVersion();
  const [recent, refresh] = useRecent(instrumentShortlists);
  const setOpen = (on: boolean) => { setSettings({ showInstruments: on }); refresh(); };
  const { entries, search } = useMemo(() => {
    void version; void rackTemplate; // what is saved, and which template is the default, is read again when it changes
    const { favourites } = instrumentShortlists.read();
    /** How many tracks play each instrument, by its name. */
    const counts = new Map<string, number>();
    for (const n of inSong.split('\n')) counts.set(n, (counts.get(n) ?? 0) + 1);
    const list = instrumentChoices(onAdd).map(c => ({
      ...c,
      entry: () => {
        const e = c.entry(), n = counts.get(c.name);
        return {
          ...e, star: starOf(instrumentShortlists, favourites, c.key, c.name), badge: n ? `×${n}` : undefined,
          onSelect: () => { instrumentShortlists.noteAdded(c.key); e.onSelect(); },
        };
      },
    }));
    const byKey = new Map(list.map(c => [c.key, c]));
    const all = instrumentsToChoose(list);
    const short = (k: ShortlistKey, prefix: string) => { const c = byKey.get(k); return c ? { ...all.entryOf(c), key: prefix + c.key } : null; };
    const own = all.saved().items;
    const entries: MenuEntry[] = [
      ...newEntries('A track to build an instrument in.', t => onAdd(t.patch, '')),
      ...shortlistEntries(favourites, recent, short),
      ...(own.length ? [{ kind: 'head' as const, key: 'mine', label: 'My instruments' }, ...own] : []),
      { kind: 'head', key: 'presets', label: 'Presets' },
      ...all.categories(instrumentCategoryStore.all()),
    ];
    return { entries, search: all.search() };
  }, [onAdd, version, rackTemplate, inSong, recent]);
  return <Palette label="Add track" tip="Adds a track that plays the instrument you click, in a copy of its own." open={open} onOpen={setOpen} entries={entries} search={search} onLeave={refresh} />;
});
