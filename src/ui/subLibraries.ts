// Sub-patch libraries installed in this browser (see core/subLibraryFile.ts). Each one shows in the
// Add module panel under its own name, after My sub-patches.
import { readLibraryFile, writeLibraryFile, type SubLibrary } from '../core/subLibraryFile';
import { savedChanged } from './savedChanges';

/** An installed library, and when it was installed. */
export interface InstalledLibrary extends SubLibrary { installed: string }

const KEY = 'modsynth.sublibs.v1';

/** The installed libraries, by name, each checked again as when it was installed; damaged ones are skipped. */
export function readInstalled(): InstalledLibrary[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.flatMap(x => {
      const lib = readLibraryFile(typeof x?.file === 'string' ? x.file : '');
      return lib ? [{ ...lib, installed: String(x.installed ?? '') }] : [];
    }).sort((a, b) => a.name.localeCompare(b.name));
  } catch { return []; }
}

/** Stores the list; false if this browser will not let the page store it. */
function write(list: InstalledLibrary[]) {
  try {
    // Each is kept as its file text (samples stay in the app's sample store), so it is checked the same way on every read
    localStorage.setItem(KEY, JSON.stringify(list.map(l => ({ installed: l.installed, file: writeLibraryFile({ ...l, samples: undefined }) }))));
    savedChanged();
    return true;
  } catch { return false; }
}

/** Installs the sub-patches of a library, replacing an installed one of the same name. Returns whether it replaced one, or null if it could not be stored. */
export function install(lib: SubLibrary): { replaced: boolean } | null {
  const rest = readInstalled().filter(l => l.name.toLowerCase() !== lib.name.toLowerCase());
  const replaced = rest.length !== readInstalled().length;
  return write([...rest, { ...lib, modules: undefined, samples: undefined, installed: new Date().toISOString() }]) ? { replaced } : null;
}

/** Removes the installed library of that name. */
export const uninstall = (name: string) => write(readInstalled().filter(l => l.name !== name));
