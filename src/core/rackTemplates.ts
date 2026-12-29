// Templates for racks: a rack to begin a new instrument from, with its modules, knobs, cables and layout. A new instrument is a copy of
// it, and keeps no tie to it. Where the user's own are kept, and which one is the default, is in ui/templates/templateStore.ts.
import { withoutLines } from './automation';
import { isSameName } from './origin';
import type { Patch } from './types';

/** A template: its name, a few words on it, and the rack. mine: it is the user's own; one of them may have the name of a built-in one. */
export interface RackTemplate { name: string; mine: boolean; desc?: string; patch: Patch }

/** Which template is meant, as a setting keeps it. */
export type TemplateRef = Pick<RackTemplate, 'name' | 'mine'>;

/** Whether two of these are the same template. */
export const isSameTemplate = (a: TemplateRef, b: TemplateRef) => a.mine === b.mine && isSameName(a.name, b.name);

/**
 * A rack as a template keeps it: without what tells of one instrument, which are its name, description, category and General MIDI
 * program and where it came from, and without the lines of its knobs, which belong to a song. All else stays.
 */
export function asTemplate(p: Patch): Patch {
  const { name, desc, category, gm, builtin, ...rack } = withoutLines(p);
  return rack;
}

/** A setting read back that says which template is meant, or undefined. */
export function tidyTemplateRef(x: unknown): TemplateRef | undefined {
  const { name, mine } = (x ?? {}) as Partial<TemplateRef>;
  return typeof name === 'string' && name.trim() ? { name, mine: !!mine } : undefined;
}
