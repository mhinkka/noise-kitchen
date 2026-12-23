// Everything in this browser that can use a sample, for telling where one is used before it is deleted. A new place that keeps instruments,
// modules or clips must be added here, or a sample it needs could be deleted unasked.
// The undo history is not one: its steps go back in order, so a sample deleted comes back before the song that used it.
import { readClip } from '../../core/clipboard';
import { samplesOf } from '../../core/multi';
import { samplesOfSong, songHolder, trackHolders, type SampleHolder } from '../../core/sampleUse';
import type { Song } from '../../core/song';
import { sampleIds } from '../../core/subpatch';
import { clipSamples } from '../../core/takeChoices';
import type { Copied } from '../../core/trackCopy';
import type { ModuleState } from '../../core/types';
import { readLibrary } from '../library';
import { readAllPresets } from '../modulePresetStore';
import { savedSongs } from '../songLibrary';
import { readInstalled } from '../subLibraries';
import { readSubs } from '../subLibrary';
import { trackClipboard } from '../tracks/trackClipboard';

const ofModules = (modules: ModuleState[]) => new Set(sampleIds({ modules, cables: [] }));

/** The samples of what was copied in the tracks view. */
function ofCopied(c: Copied | null): Set<string> {
  if (!c) return new Set();
  return c.kind === 'track' ? samplesOfSong({ tracks: [c.track] } as Song) : new Set(c.rows.flat().flatMap(clipSamples));
}

/** All of them: the tracks of the open song, then what is saved. */
export function sampleHolders(song: Song): SampleHolder[] {
  return [
    ...trackHolders(song),
    ...savedSongs.read().map(s => songHolder(`Saved song “${s.name}”`, s.value)),
    ...readLibrary().map(i => ({ where: `Saved instrument “${i.name}”`, ids: new Set(sampleIds(i.patch)) })),
    ...readSubs().map(s => ({ where: `Sub-patch “${s.name}” in My sub-patches`, ids: ofModules([s.module]) })),
    ...readInstalled().map(l => ({ where: `Library “${l.name}”`, ids: ofModules(l.subs.map(s => s.module)) })),
    ...readAllPresets().map(p => ({ where: `Module preset “${p.name}”`, ids: new Set(samplesOf(p.state)) })),
    { where: 'Modules copied last', ids: ofModules(readClip()?.modules ?? []) },
    { where: 'Track or clips copied last', ids: ofCopied(trackClipboard.read()) },
  ];
}
