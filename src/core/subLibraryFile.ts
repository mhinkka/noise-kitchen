// Sub-patch library files: a named set of sub-patches in one .json file, to share sub-patches with
// other people or move them to another browser. Installing one adds its sub-patches to the Add module
// menu under the library's name. A file can bring modules written as code too, as those of module library files. Samples loaded into SAMPLERs inside are embedded, as in instrument files.
import { moduleWithoutLines } from './automation';
import { readModules, type LibraryModule } from './moduleLibraryFile';
import { sanitize } from './patch';
import { sampleIds } from './subpatch';
import type { ModuleState, Patch } from './types';

/** The format name written into library files, so other JSON is not taken for one. */
export const LIBRARY_FORMAT = 'noise-kitchen-sub-patches';
/** The newest library file version this app writes and reads. */
export const LIBRARY_VERSION = 1;
/** The longest library name kept. */
export const MAX_LIBRARY_NAME = 40;
/** The most sub-patches one library holds. */
export const MAX_LIBRARY_SUBS = 200;

/** "1 module", "3 modules": how many modules a sub-patch holds, for labels. */
export const moduleCount = (m: ModuleState) => { const n = m.sub?.patch.modules.length ?? 0; return `${n} module${n === 1 ? '' : 's'}`; };

/** A sub-patch in a library: its name and the SUB module itself. */
export interface LibrarySub { name: string; module: ModuleState }

/** A sub-patch library, as written to and read from a file. samples: embedded sample data, if any. */
export interface SubLibrary {
  name: string;
  description: string;
  subs: LibrarySub[];
  /** Modules written as code that come with them, and a line for each that was left out as the file was read. */
  modules?: LibraryModule[];
  skipped?: string[];
  samples?: unknown;
}

/** The ids of uploaded samples used anywhere inside the sub-patches; isBuiltin tells the app's own samples, which need no embedding. */
export function samplesUsed(subs: LibrarySub[], isBuiltin: (id: string) => boolean): string[] {
  const all: Patch = { modules: subs.map(s => s.module), cables: [] };
  return sampleIds(all).filter(id => !isBuiltin(id));
}

/** The text of a library file. */
export function writeLibraryFile(lib: SubLibrary): string {
  return JSON.stringify({
    format: LIBRARY_FORMAT, version: LIBRARY_VERSION,
    name: lib.name, description: lib.description,
    subs: lib.subs.map(s => ({ name: s.name, module: { ...moduleWithoutLines(s.module), bypass: undefined, midi: undefined, ctl: undefined } })),
    ...(lib.modules?.length ? { modules: lib.modules } : {}),
    ...(lib.samples ? { samples: lib.samples } : {}),
  }, null, 1);
}

/**
 * A library read from a file's text, with every sub-patch checked like a loaded patch, or null if it is
 * not a library file. Sub-patches that do not check out are left out; names are made unique.
 */
export function readLibraryFile(text: string): SubLibrary | null {
  let x: Record<string, unknown>;
  try { x = JSON.parse(text); } catch { return null; }
  if (!x || typeof x !== 'object' || x.format !== LIBRARY_FORMAT || !Array.isArray(x.subs)) return null;
  if (typeof x.version === 'number' && x.version > LIBRARY_VERSION) return null; // written by a newer app
  const name = typeof x.name === 'string' && x.name.trim() ? x.name.trim().slice(0, MAX_LIBRARY_NAME) : 'Imported library';
  const description = typeof x.description === 'string' ? x.description.trim().slice(0, 400) : '';
  const seen = new Set<string>();
  const subs = (x.subs as unknown[]).slice(0, MAX_LIBRARY_SUBS).flatMap((s): LibrarySub[] => {
    const raw = (s as { module?: unknown })?.module;
    const m = sanitize({ modules: [raw], cables: [] })?.modules[0];
    if (m?.type !== 'sub' || !m.sub) return [];
    let n = m.sub.name;
    for (let i = 2; seen.has(n); i++) n = `${m.sub.name} ${i}`;
    seen.add(n);
    return [{ name: n, module: m }];
  });
  const code = Array.isArray(x.modules) ? readModules(x.modules) : undefined;
  return { name, description, subs, ...(code?.modules.length ? { modules: code.modules } : {}), ...(code?.skipped.length ? { skipped: code.skipped } : {}), ...(x.samples ? { samples: x.samples } : {}) };
}
