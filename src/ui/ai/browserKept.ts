// What this browser keeps, for the assistant's tools (ai/savedReader.ts, ai/libraryWork.ts): the saved songs and instruments, the samples and
// the module libraries.
import { SavedReader, type Kept } from '../../ai/savedReader';
import { listSamples } from '../../audio/samples';
import { instrumentStore } from '../library';
import { zoneFacts } from '../multi/loadZones';
import { savedSongs } from '../songLibrary';
import { readInstalled } from '../subLibraries';

/** The storage of this browser. */
export const browserKept: Kept = {
  songs: savedSongs,
  instruments: instrumentStore,
  samples: listSamples,
  sampleFacts: zoneFacts,
  moduleLibraries: () => readInstalled().map(l => ({ name: l.name, subPatches: l.subs.length })),
};

/** Reads it for the assistant. */
export const savedHere = new SavedReader(browserKept);
