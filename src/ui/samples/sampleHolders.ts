// Everything in this browser that can use a sample, for telling where one is used before it is deleted. A new place that keeps instruments,
// modules or clips must be added here, or a sample it needs could be deleted unasked.
// The undo history is not one: its steps go back in order, so a sample deleted comes back before the song that used it.
import { samplesOf } from '../../core/multi';
import { songHolder, trackHolders, type SampleHolder } from '../../core/sampleUse';
import type { Song } from '../../core/song';
import { sampleIds } from '../../core/subpatch';
import { samplesOfThing } from '../../core/pasted';
import type { ModuleState } from '../../core/types';
import { appClipboard } from '../appClipboard';
import { readLibrary } from '../library';
import { readAllPresets } from '../modulePresetStore';
import { savedSongs } from '../songLibrary';
import { readInstalled } from '../subLibraries';
import { readSubs } from '../subLibrary';
import { ownTemplates } from '../templates/templateStore';

const ofModules = (modules: ModuleState[]) => new Set(sampleIds({ modules, cables: [] }));

/** All of them: the tracks of the open song, then what is saved. */
export function sampleHolders(song: Song): SampleHolder[] {
  const copied = appClipboard.read();
  return [
    ...trackHolders(song),
    ...savedSongs.read().map(s => songHolder(`Saved song “${s.name}”`, s.value)),
    ...readLibrary().map(i => ({ where: `Saved instrument “${i.name}”`, ids: new Set(sampleIds(i.patch)) })),
    ...ownTemplates().map(t => ({ where: `Rack template “${t.name}”`, ids: new Set(sampleIds(t.patch)) })),
    ...readSubs().map(s => ({ where: `Sub-patch “${s.name}” in My sub-patches`, ids: ofModules([s.module]) })),
    ...readInstalled().map(l => ({ where: `Library “${l.name}”`, ids: ofModules(l.subs.map(s => s.module)) })),
    ...readAllPresets().map(p => ({ where: `Module preset “${p.name}”`, ids: new Set(samplesOf(p.state)) })),
    { where: 'What was copied last', ids: new Set(copied ? samplesOfThing(copied) : []) },
  ];
}
