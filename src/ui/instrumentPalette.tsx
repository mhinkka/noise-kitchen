// The Add track palette at the left of the tracks: the instruments a new track can play, by category, and your own.
import { memo, useMemo } from 'react';
import type { MenuEntry } from './dropMenu';
import { readLibrary } from './library';
import { Palette } from './palette';
import { instrumentChoices, type LoadInstrument } from './presetMenu';
import { useSavedVersion } from './savedChanges';
import { setSettings, useSettings } from './settings';

const setOpen = (on: boolean) => setSettings({ showInstruments: on });

/** The palette. onAdd adds a track with a copy of the instrument chosen, or with an empty rack when it has no name. */
export const InstrumentPalette = memo(function InstrumentPalette({ onAdd }: { onAdd: LoadInstrument }) {
  const { showInstruments: open } = useSettings();
  const version = useSavedVersion();
  const { entries, search } = useMemo(() => {
    void version; // what is saved is read again when it changes
    const { saved, categories, search } = instrumentChoices(onAdd), lib = readLibrary();
    const entries: MenuEntry[] = [
      { key: 'new', label: 'Empty rack', sep: true, title: 'A track with nothing in its rack yet, to build an instrument in.', onSelect: () => onAdd({ modules: [], cables: [] }, '') },
      saved(lib),
      ...categories(lib),
    ];
    return { entries, search: search(lib) };
  }, [onAdd, version]);
  return <Palette label="Add track" tip="Adds a track that plays the instrument you click, in a copy of its own." open={open} onOpen={setOpen} entries={entries} search={search} />;
});
