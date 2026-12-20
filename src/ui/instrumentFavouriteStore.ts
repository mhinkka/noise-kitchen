// Favourite and recently added entries of the Add track panel. An entry's key is that of its instrument (see
// instrumentChoices in presetMenu.tsx), which is made of its name: renaming a saved instrument drops it from the lists.
import { instrumentChoices } from './presetMenu';
import { ShortlistStore } from './shortlistStore';

/** The instrument lists. An entry is there while its instrument is. */
export const instrumentShortlists = new ShortlistStore('modsynth.instfavs.v1',
  k => instrumentChoices(() => { /* only the keys are wanted */ }).some(c => c.key === k));
