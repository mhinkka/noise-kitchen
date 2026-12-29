// Templates for racks: a rack to begin a new instrument from, with its modules, knobs, cables and layout. A new instrument is a copy of
// it, and keeps no tie to it. Where the user's own are kept, and which one is the default, is in ui/templates/templateStore.ts.
import { withoutLines } from './automation';
import { MAX_DESC, tidyText } from './instrumentInfo';
import { isSameName } from './origin';
import type { Patch } from './types';

/** A template: its name, a few words on it (Markdown), and the rack. mine: it is the user's own; one of them may have the name of a built-in one. */
export interface RackTemplate { name: string; mine: boolean; desc?: string; patch: Patch }

/** Which template is meant, as a setting keeps it. */
export type TemplateRef = Pick<RackTemplate, 'name' | 'mine'>;

/** Whether two of these are the same template. */
export const isSameTemplate = (a: TemplateRef, b: TemplateRef) => a.mine === b.mine && isSameName(a.name, b.name);

/**
 * A rack as a template keeps it: without what tells of one instrument, which are its name, description, category and General MIDI
 * program and where it came from, and without the lines of its knobs, which belong to a song. All else stays. about: the words on the
 * template itself, kept as the description of the rack.
 */
export function asTemplate(p: Patch, about?: string): Patch {
  const { name, desc, category, gm, builtin, ...rack } = withoutLines(p), words = tidyText(about, MAX_DESC);
  return words ? { ...rack, desc: words } : rack;
}

/** One of the user's own as it is kept: its words apart from the rack, so that an instrument made from it does not get them. */
export function ownTemplate(name: string, { desc, ...patch }: Patch): RackTemplate {
  return { name, mine: true, ...(desc ? { desc } : {}), patch };
}

/** A setting read back that says which template is meant, or undefined. */
export function tidyTemplateRef(x: unknown): TemplateRef | undefined {
  const { name, mine } = (x ?? {}) as Partial<TemplateRef>;
  return typeof name === 'string' && name.trim() ? { name, mine: !!mine } : undefined;
}
