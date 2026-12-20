// Module libraries installed in this browser (see core/moduleLibraryFile.ts). Their modules are
// registered with the module registry when the page starts and whenever the list changes, so they
// appear in the Add module panel and play like built-in modules.
import { savedChanged } from './savedChanges';
import { librarySlug, libraryType, readModuleLibraryFile, writeModuleLibraryFile, type LibraryModule, type ModuleLibrary } from '../core/moduleLibraryFile';
import type { CustomType } from '../core/types';
import { registerModule, unregisterModule } from '../modules';
import { scriptedSpec } from '../modules/scripted';

/** An installed module library, and when it was installed. */
export interface InstalledModules { library: ModuleLibrary; installed: string }

const KEY = 'modsynth.modlibs.v1';

/** The installed module libraries by name, each checked again as when it was installed. */
export function readInstalledModules(): InstalledModules[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.flatMap(x => {
      const r = readModuleLibraryFile(typeof x?.file === 'string' ? x.file : '');
      return r ? [{ library: r.library, installed: String(x.installed ?? '') }] : [];
    }).sort((a, b) => a.library.name.localeCompare(b.library.name));
  } catch { return []; }
}

/** Stores the list and registers its modules again; false if this browser will not let the page store it. */
function write(list: InstalledModules[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.map(l => ({ installed: l.installed, file: writeModuleLibraryFile(l.library) }))));
  } catch { return false; }
  registerInstalledModules();
  savedChanged();
  return true;
}

/** The types this file registered last time, to take away those no longer installed. */
let registered = new Set<CustomType>();

/** Registers the modules of every installed library, and takes away those of libraries removed since. */
export function registerInstalledModules() {
  const now = new Set<CustomType>();
  for (const { library } of readInstalledModules()) {
    for (const m of library.modules) {
      const spec = scriptedSpec(library.name, m);
      registerModule(spec);
      now.add(spec.def.type as CustomType);
    }
  }
  for (const t of registered) if (!now.has(t)) unregisterModule(t);
  registered = now;
}

/** Whether two library names are the same library: the same once made into a type name, so their modules' types cannot clash. */
const same = (a: string, b: string) => librarySlug(a) === librarySlug(b);

/** Installs a library, replacing an installed one of the same name. Returns whether it replaced one, or null if it could not be stored. */
export function installModules(library: ModuleLibrary): { replaced: boolean } | null {
  const all = readInstalledModules();
  const rest = all.filter(l => !same(l.library.name, library.name));
  return write([...rest, { library, installed: new Date().toISOString() }]) ? { replaced: rest.length !== all.length } : null;
}

/**
 * Adds one module to the installed library of that name, making the library if there is none and
 * replacing a module with the same id. Returns the module's type, or null if it could not be stored.
 */
export function addModule(libraryName: string, m: LibraryModule): CustomType | null {
  const all = readInstalledModules();
  const old = all.find(l => same(l.library.name, libraryName));
  const library: ModuleLibrary = old
    ? { ...old.library, modules: [...old.library.modules.filter(x => x.id !== m.id), m] }
    : { name: libraryName, description: '', modules: [m] };
  const ok = write([...all.filter(l => l !== old), { library, installed: new Date().toISOString() }]);
  return ok ? libraryType(library.name, m.id) : null;
}

/** Removes the installed module library of that name. Its modules in the rack become placeholders when the rack is next checked. */
export const uninstallModules = (name: string) => write(readInstalledModules().filter(l => l.library.name !== name));
