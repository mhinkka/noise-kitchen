// Instruments saved in this browser, and instrument files: reading, writing, export and import. The
// Instrument properties dialog (instrumentDialog.tsx) uses these.
import { sanitize } from '../core/patch';
import type { Patch } from '../core/types';
import { exportSamples, isBuiltin } from '../audio/samples';

/** An instrument saved in this browser. */
export interface Saved { name: string; saved: string; patch: Patch }
const LIB_KEY = 'modsynth.library.v1';
const FORMAT = 'modsynth-instrument';

/** The instruments saved in this browser, skipping any that are damaged. */
export function readLibrary(): Saved[] {
  try {
    const raw = JSON.parse(localStorage.getItem(LIB_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.flatMap(x => {
      const patch = sanitize(x?.patch);
      return patch && typeof x.name === 'string' ? [{ name: x.name, saved: String(x.saved ?? ''), patch }] : [];
    });
  } catch { return []; }
}
export function writeLibrary(lib: Saved[]) {
  try { localStorage.setItem(LIB_KEY, JSON.stringify(lib)); return true; } catch { return false; }
}

/** Saves an instrument in this browser, replacing one of the same name; false if storage is unavailable. */
export function saveToLibrary(name: string, patch: Patch) {
  const n = name.trim().slice(0, 60);
  const lib = readLibrary().filter(x => x.name.toLowerCase() !== n.toLowerCase());
  return writeLibrary([{ name: n, saved: new Date().toISOString(), patch }, ...lib]);
}

/** Instrument file text. Uploaded samples the patch uses are embedded as base64, so the file is self-contained. */
export async function toFile(name: string, patch: Patch) {
  const ids = [...new Set(patch.modules.map(m => m.sample).filter((id): id is string => !!id && !isBuiltin(id)))];
  const samples = await exportSamples(ids);
  return JSON.stringify({ format: FORMAT, version: 2, name, patch, ...(ids.length ? { samples } : {}) }, null, 1);
}

/** Accepts an exported instrument file, or a bare patch. */
export function fromFile(text: string): { name: string; patch: Patch; samples?: unknown } | null {
  try {
    const x = JSON.parse(text);
    const patch = sanitize(x?.format === FORMAT ? x.patch : x);
    if (!patch || !patch.modules.length) return null;
    return { name: typeof x?.name === 'string' && x.name.trim() ? x.name.trim().slice(0, 60) : 'Imported instrument', patch, samples: x?.samples };
  } catch { return null; }
}
