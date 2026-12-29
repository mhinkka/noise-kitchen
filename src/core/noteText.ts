// The text on a NOTE module: how long it may be, and changing it.
import type { ModuleState, Patch } from './types';

/** The longest text of a NOTE, in characters. */
export const MAX_NOTE = 2000;

/** Text read back from storage or typed in, as a NOTE keeps it; undefined for none. */
export function tidyNote(x: unknown): string | undefined {
  return typeof x === 'string' && x.trim() ? x.slice(0, MAX_NOTE) : undefined;
}

/** The patch with other text on NOTE module id; an empty one takes it away. */
export function withNoteText(p: Patch, id: string, raw: string): Patch {
  const text = tidyNote(raw);
  const written = ({ text: _old, ...m }: ModuleState): ModuleState => (text ? { ...m, text } : m);
  return { ...p, modules: p.modules.map(m => (m.id === id ? written(m) : m)) };
}
