// What the documentation of a view is made of: what it is for, how to begin, each control and each shortcut. The texts are one file per view beside this,
// and ui/viewHelp.tsx shows them. The controls of a toolbar are written by the ids of core/toolbars.ts, so that the type check fails for a tool without a text.
import { TOOLBARS, type ToolbarId, type ToolDef, type ToolId } from '../toolbars';

/** The views that have documentation. */
export type ViewGuideId = 'main' | 'tracks' | 'instrument' | 'roll' | 'drums' | 'sample';

/** One control: its name as the app writes it, and what it does. */
export interface GuideEntry { name: string; text: string }
/** Controls that belong together. */
export interface GuideGroup { title: string; entries: readonly GuideEntry[] }

/**
 * One thing that the keyboard does, or the mouse with a key held. keys: the shortcuts for it, any of which will do, each as on a PC (`Ctrl+Shift+D`);
 * what is not a key, as `drag` or `click`, is in small letters (see keyCaps in core/shortcuts.ts).
 */
export interface KeyEntry { keys: readonly string[]; does: string }
/** Shortcuts that belong together. */
export interface KeyGroup { title: string; entries: readonly KeyEntry[] }

/** The documentation of one view. In its texts a shortcut stands in brackets, which are left out where there is no keyboard. */
export interface ViewGuide {
  id: ViewGuideId;
  title: string;
  /** What the view is for. */
  about: string;
  /** How to use it, step by step. */
  usage: readonly string[];
  controls: readonly GuideGroup[];
  keys: readonly KeyGroup[];
}

/** The controls of a toolbar, by the names and in the order it has them. texts: what each does, or null for one that this view does not have. */
export function toolGroup<B extends ToolbarId>(bar: B, title: string, texts: Readonly<Record<ToolId<B>, string | null>>): GuideGroup {
  const of = texts as Readonly<Record<string, string | null>>;
  return { title, entries: (TOOLBARS[bar].items as readonly ToolDef[]).flatMap(x => { const text = of[x.id]; return text ? [{ name: x.name, text }] : []; }) };
}
