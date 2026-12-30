// What the drums are called where a kit is shown: by the sounds chosen for them, also samples, and by their usual names where no kit is meant.
import { createContext, useContext, useMemo, useSyncExternalStore } from 'react';
import { listSamples, onSamplesChanged } from '../../audio/samples';
import { kitIn, soundName } from '../../core/kitSounds';
import { drumName } from '../../core/rollRows';
import type { KitSounds, Patch } from '../../core/types';

/** Gives the name of the drum that a note plays. */
export type DrumNames = (note: number) => string;

/** A kit as it is shown: the sounds chosen for its drums, their names, and whether the sample of one is not in this browser. */
export interface ShownKit { sounds?: KitSounds; name: DrumNames; missing(note: number): boolean }

/** The kit with these sounds. */
export function useShownKit(sounds: KitSounds | undefined): ShownKit {
  const samples = useSyncExternalStore(onSamplesChanged, listSamples);
  return useMemo(() => {
    const nameOf = (id: string) => samples.find(s => s.id === id)?.name;
    return { sounds, name: note => soundName(sounds, note, nameOf), missing: note => { const id = sounds?.[note]?.sample; return !!id && nameOf(id) === undefined; } };
  }, [sounds, samples]);
}

/** The kit of an instrument. */
export const useKitOf = (instrument: Patch): ShownKit => useShownKit(useMemo(() => kitIn(instrument)?.sounds, [instrument]));

/** The names for the kit that is shown. */
export const DrumNamesContext = createContext<DrumNames>(drumName);

/** The names to show. */
export const useDrumNames = () => useContext(DrumNamesContext);
