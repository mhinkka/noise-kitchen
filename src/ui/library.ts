// Instruments saved in this browser, and instrument files: reading, writing, export and import. The
// Instrument properties dialog (instrumentDialog.tsx) uses these.
import { withoutLines } from '../core/automation';
import { instrumentFields, instrumentIn, isInstrumentFile } from '../core/fileText';
import { instrumentName, ownInstrument } from '../core/instrumentInfo';
import { distance } from '../core/originalInstrument';
import { sanitize } from '../core/patch';
import type { Patch } from '../core/types';
import { isBuiltin, presetNamed, withBuiltinGm } from '../presets';
import { embedSamples } from './fileSamples';
import { orReplace } from './replaceMine';
import { SavedStore } from './savedStore';

/** An instrument saved in this browser. */
export interface Saved { name: string; saved: string; patch: Patch }

/** Keeps instruments without the lines their knobs follow, which belong to the song they are in. */
class InstrumentStore extends SavedStore<Patch> {
  save(name: string, p: Patch) { return super.save(name, withoutLines(p)); }
}

/** The instruments saved in this browser. All are the user's own. */
export const instrumentStore = new InstrumentStore('modsynth.library.v1', 'patch', x => { const p = sanitize(x); return p?.builtin ? ownInstrument(p) : p; });

/** The instruments saved, by name, as they were when last asked for: songs from before ask for one after another. */
let namesakes = { text: '', of: new Map<string, Patch>() };
function namesake(name: string): Patch | undefined {
  const { text } = instrumentStore, key = name.toLowerCase();
  if (text !== namesakes.text) namesakes = { text, of: new Map(instrumentStore.read().map(x => [x.name.trim().toLowerCase(), x.value])) };
  return namesakes.of.get(key);
}

/**
 * An instrument read back, which older versions did not mark as built in or as the user's own: under the name of a built-in one it is that
 * one, unless it is more like one saved under that name. One that is built in gets its General MIDI program if it has none.
 */
export function toldInstrument(p: Patch): Patch {
  const built = p.builtin === undefined && presetNamed(p.name ?? '');
  if (!built) return withBuiltinGm(p);
  const mine = namesake(built.name);
  return withBuiltinGm({ ...p, builtin: mine && distance(p, mine) < distance(p, built.patch) ? false : built.name });
}

/** Whether a name is a placeholder that should not be saved as is. */
const isUntitled = (n: string) => !n.trim() || n === 'Untitled';

/** Why an instrument cannot be saved under the name it has, for the user, or nothing to say where it has none yet; undefined if it can. */
export function instrumentWaits(p: Patch): string | undefined {
  const name = instrumentName(p);
  if (isUntitled(name)) return '';
  return isBuiltin(p) ? `“${name}” is a built-in instrument. Give it a name of your own to save it${orReplace(instrumentStore, name)}.` : undefined;
}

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
    return found && { ...found, patch: toldInstrument({ ...found.patch, name: found.name }), samples: x.samples };
  } catch { return null; }
}
