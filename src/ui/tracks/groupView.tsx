// How track groups look (core/groups.ts): the button that says a track is one and folds its tracks away, in the head of its row and in the mixer, what
// a folded group hides, and the clips of its tracks drawn small on its lane. Which groups are folded is a matter of the view, kept in the settings.
import { useCallback, useMemo } from 'react';
import { groupOf } from '../../core/groups';
import { trackName, type Song, type Track } from '../../core/song';
import { keptIds, setSettings, useSettings } from '../settings';

/** Which groups are folded. */
export interface GroupFolds { has(id: string): boolean; toggle(id: string): void }

/** The folded groups, over a reload too. */
export function useGroupFolds(): GroupFolds {
  const { groupFolds } = useSettings();
  const toggle = useCallback((id: string) => setSettings({ groupFolds: groupFolds.includes(id) ? groupFolds.filter(x => x !== id) : keptIds([...groupFolds, id]) }), [groupFolds]);
  return useMemo(() => ({ has: (id: string) => groupFolds.includes(id), toggle }), [groupFolds, toggle]);
}

/** The tracks that show: all but those in folded groups. */
export const tracksInSight = (s: Song, folded: (groupId: string) => boolean): Track[] => s.tracks.filter(t => t.group === undefined || !folded(t.group));

/** What dropping a track on another would do, in a few words. */
export function joinText(s: Song, ontoId: string): string {
  const onto = s.tracks.find(t => t.id === ontoId)!, group = onto.isGroup ? onto : groupOf(s, onto);
  return group ? `Put into “${trackName(group)}”` : `Group with “${trackName(onto)}”`;
}

/** The mark of a group, in place of the buttons for notes: a click folds its tracks away, or shows them again. */
export function GroupButton({ name, count, folded, onFold }: { name: string; count: number; folded: boolean; onFold(): void }) {
  const what = `${count} ${count === 1 ? 'track' : 'tracks'}`;
  return (
    <button className="trk-group" aria-expanded={!folded} aria-label={`Tracks of ${name}`} onClick={onFold}
      title={`A group of ${what}: their sound goes through here, so its volume, pan, mute, solo, sends and effects work on all of them. Click to ${folded ? 'show its tracks' : 'fold its tracks away'}.`}>
      {folded ? '▸' : '▾'}<span> Group of {count}</span>
    </button>
  );
}

/** The clips of a group's tracks, small, a line for each track. */
export function GroupClips({ tracks, zoom }: { tracks: readonly Track[]; zoom: number }) {
  return (
    <div className="tl-group" aria-hidden="true">
      {tracks.map((t, i) => t.clips.map(c => (
        <i key={c.id} style={{ left: c.start * zoom, width: c.length * zoom, top: `${(i / tracks.length) * 100}%`, height: `clamp(2px, calc(${100 / tracks.length}% - 2px), 12px)`, background: t.color }} />
      )))}
    </div>
  );
}
