// Instruments saved in this browser, and instrument files: reading, writing, export and import. The
// Instrument properties dialog (instrumentDialog.tsx) uses these.
import { withoutLines } from '../core/automation';
import { instrumentFields, instrumentIn, isInstrumentFile } from '../core/fileText';
import { sanitize } from '../core/patch';
import type { Patch } from '../core/types';
import { embedSamples } from './fileSamples';
import { SavedStore } from './savedStore';

/** An instrument saved in this browser. */
export interface Saved { name: string; saved: string; patch: Patch }

/** Keeps instruments without the lines their knobs follow, which belong to the song they are in. */
class InstrumentStore extends SavedStore<Patch> {
  save(name: string, p: Patch) { return super.save(name, withoutLines(p)); }
}

/** The instruments saved in this browser. */
export const instrumentStore = new InstrumentStore('modsynth.library.v1', 'patch', x => sanitize(x));

/** The instruments saved in this browser, skipping any that are damaged. */
export const readLibrary = (): Saved[] => instrumentStore.read().map(({ value, ...x }) => ({ ...x, patch: value }));

/** Instrument file text. Uploaded samples the patch uses are embedded as base64, so the file is self-contained. */
export async function toFile(name: string, patch: Patch) {
  return JSON.stringify({ ...instrumentFields({ name, patch }), ...await embedSamples([patch]) }, null, 1);
}

/** Accepts an exported instrument file, or a bare patch. */
export function fromFile(text: string): { name: string; patch: Patch; samples?: unknown } | null {
  try {
    const x = JSON.parse(text);
    const found = x && isInstrumentFile(x) ? instrumentIn(x) : null;
    return found && { ...found, samples: x.samples };
  } catch { return null; }
}
