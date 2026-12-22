// Tells which tracker file some bytes are, and reads it. Pure rules.
import type { TrackerModule } from './module';
import { readMod, textAt } from './readMod';
import { isXm, readXm } from './readXm';

/** The largest file read, in bytes. */
export const MAX_TRACKER_BYTES = 32 * 1024 * 1024;

/** Formats known by their first bytes, or by some further on, that cannot be opened. */
const OTHERS: readonly [at: number, mark: string, error: string][] = [
  [0, 'IMPM', 'That is an Impulse Tracker file, which cannot be opened. MOD and XM files can.'],
  [44, 'SCRM', 'That is a Scream Tracker file, which cannot be opened. MOD and XM files can.'],
  [0, 'PP20', 'That file is packed with PowerPacker. Unpack it first, and open what comes out.'],
];

/** Names Amiga and PC trackers give their files: song.mod, or mod.song. */
const NAME = /\.(mod|nst|stk|m15|ust|xm|s3m|it)$|^(mod|nst|stk|ust|xm)\./i;
/** Whether a file is named as a tracker file. */
export const isTrackerName = (name: string) => NAME.test(name);

/** The module in a file, why it cannot be opened, or null for something else than a tracker file. */
export function readTracker(b: Uint8Array, name: string): TrackerModule | { error: string } | null {
  const other = OTHERS.find(([at, mark]) => textAt(b, at, mark.length) === mark);
  if (other) return { error: other[2] };
  if (b.length > MAX_TRACKER_BYTES) return isTrackerName(name) ? { error: 'That file is too large.' } : null;
  if (isXm(b)) return readXm(b);
  const m = readMod(b, isTrackerName(name));
  return m ?? (isTrackerName(name) ? { error: 'That tracker file could not be read. It may be damaged, or packed.' } : null);
}

/** A song's name from a file's, for a module without a title. */
export const nameOfTracker = (file: string) => file.replace(NAME, '').replace(/_+/g, ' ').trim();
