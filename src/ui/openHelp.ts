// What the help window shows, if it is open: the guide of a view, or the documentation of a module. One at a time, wherever it was asked for;
// ui/helpShown.tsx draws it (an Observer). It is there again after a reload of the page.
import { useSyncExternalStore } from 'react';
import type { ModType } from '../core/types';
import { VIEW_GUIDES, type ViewGuideId } from '../core/viewGuides';
import { viewMemory, type ViewMemory } from './viewMemory';

/** What is open. section: the heading of a guide's controls to show first, or its beginning; back: it was open before the page was loaded again. */
export type OpenedHelp = ({ view: ViewGuideId; section?: string; module?: undefined } | { module: ModType; view?: undefined; section?: undefined }) & { back?: true };

/** Its name, which tells one from another. */
export const helpKey = (h: OpenedHelp) => (h.module ? `module:${h.module}` : `view:${h.view}`);

/** What a name stands for. */
function named(key: unknown): OpenedHelp | null {
  const [, kind, id] = /^(view|module):(.+)$/.exec(typeof key === 'string' ? key : '') ?? [];
  if (kind === 'view') { const g = VIEW_GUIDES.find(x => x.id === id); return g ? { view: g.id } : null; }
  return kind ? { module: id as ModType } : null; // a module of a library may be loaded later: who draws it sees whether it is known
}

/** Which help is open. */
export class OpenHelp {
  #now: OpenedHelp | null;
  readonly #listeners = new Set<() => void>();

  constructor(memory: Pick<ViewMemory, 'take' | 'watch'>) {
    const left = named(memory.take('help'));
    this.#now = left && { ...left, back: true };
    memory.watch('help', () => this.#now && helpKey(this.#now));
  }

  /** The one open, or null. */
  readonly now = () => this.#now;
  /** Opens one in place of any other. */
  readonly open = (to: OpenedHelp) => this.#set(to);
  /** As a press on its ? does: opens it, or closes it if it is what shows. */
  readonly toggle = (to: OpenedHelp) => {
    const { now } = this;
    if (now() && helpKey(now()!) === helpKey(to) && now()!.section === to.section) this.close(); else this.open(to);
  };
  readonly close = () => { if (this.#now) this.#set(null); };
  /** Calls cb when it changes. Returns a function that stops listening. */
  readonly subscribe = (cb: () => void) => { this.#listeners.add(cb); return () => { this.#listeners.delete(cb); }; };

  #set(to: OpenedHelp | null) { this.#now = to; this.#listeners.forEach(cb => cb()); }
}

/** The help that is open. */
export const openHelp = new OpenHelp(viewMemory);
/** The same as a hook. */
export const useOpenHelp = () => useSyncExternalStore(openHelp.subscribe, openHelp.now);
/** What the ? of a module does. */
export const toggleModuleHelp = (module: ModType) => openHelp.toggle({ module });
