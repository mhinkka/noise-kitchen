// The instruments a search for a sound may begin with: those of a category that play one note of a track by themselves, built-in and the user's own.
import { sameCategory } from '../core/categories';
import { noteRoute } from '../core/songPlayback';
import { shapingKnobs, type MatchStart } from '../core/soundMatch';
import type { Patch } from '../core/types';
import { PRESETS } from './index';

/** Whether a note on it sounds by itself, and there is something to turn. */
const playable = (p: Patch) => noteRoute(p).names.length > 0 && shapingKnobs(p).length > 0;

/** Those of a category. own: the instruments saved in this browser. */
export function playableIn(category: string, own: readonly { name: string; patch: Patch }[]): MatchStart[] {
  return [...PRESETS.filter(p => sameCategory(p.category, category)), ...own.filter(s => s.patch.category && sameCategory(s.patch.category, category))].filter(p => playable(p.patch)).map(({ name, patch }) => ({ name, patch }));
}
