// Modules from module libraries: a ModuleSpec made from a library entry (core/moduleLibraryFile.ts). Their
// panel is ui/panels/scripted.tsx, whichever library they are from.
import { scriptedClass } from '../audio/ScriptedAudio';
import { libraryDef, libraryDoc, type LibraryModule } from '../core/moduleLibraryFile';
import type { ModuleSpec } from '../core/types';

/** The playable module of a library entry, ready to register (see modules/index.ts registerModule). */
export function scriptedSpec(library: string, m: LibraryModule): ModuleSpec {
  const def = libraryDef(library, m);
  return { def, doc: libraryDoc(library, m), audio: scriptedClass(def, m.code) };
}
