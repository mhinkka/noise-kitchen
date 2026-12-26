// The wavetable a WAVE plays, ready to be drawn. One from a file has to be read first: 'missing' tells that this browser does not have it.
import { useSyncExternalStore } from 'react';
import { loadedTables, tableNow } from '../../audio/loadedTables';
import type { Wave } from '../../core/wavetable';

/** Follows it. undefined: it is being prepared. */
export const useTable = (w: Wave | undefined) => useSyncExternalStore(loadedTables.subscribe, () => tableNow(w));
