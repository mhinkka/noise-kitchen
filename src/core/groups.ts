// Track groups: a group is a track of its own that the sound of other tracks goes through, so that they share its volume, mute, solo, lines and
// sends, and the effects in its instrument. That instrument starts from RETURN, as that of an effect track does (core/sends.ts), but here it brings
// in all of its tracks' sound; without a RETURN the sound goes straight to the group's volume. A song keeps the tracks of a group right after it,
// and a group is never in another. Pure rules; core/song.ts keeps to them wherever tracks change places. See decision 102.
import { takesSends } from './sends';
import type { Song, Track } from './song';

/** Whether a track is a group, which others can be in. */
export const isGroup = (t: Pick<Track, 'isGroup'>) => !!t.isGroup;

/** The group a track is in, if any. */
export const groupOf = (s: Pick<Song, 'tracks'>, t: Track): Track | undefined => (t.group === undefined ? undefined : s.tracks.find(x => x.id === t.group));

/** The tracks in a group, from the top. */
export const membersOf = (s: Pick<Song, 'tracks'>, groupId: string): Track[] => s.tracks.filter(t => t.group === groupId);

/** The groups of a song, from the top. */
export const groupsOf = (s: Pick<Song, 'tracks'>): Track[] => s.tracks.filter(isGroup);

/** The track that is switched off where one is not computed: itself, or its group; undefined if it is computed. */
export function offBy(s: Pick<Song, 'tracks'>, t: Track): Track | undefined {
  const group = groupOf(s, t);
  return t.off ? t : group?.off ? group : undefined;
}

/** Whether a track is computed: it is on, and so is its group. */
export const isOn = (s: Pick<Song, 'tracks'>, t: Track) => !offBy(s, t);

/** Where the sound of a track goes: into its group, straight to the group's volume when nothing in the group's instrument takes it; undefined for the song's output. */
export function outputOf(s: Pick<Song, 'tracks'>, t: Track): { to: string; direct: boolean } | undefined {
  const g = groupOf(s, t);
  return g && { to: g.id, direct: !takesSends(g.instrument) };
}

/** A track without what puts it in a group. */
export const ungrouped = <T extends Track>({ group: _old, ...t }: T): T => t as T;
/** A track in a group, or in none. */
export const inGroup = (t: Track, group: string | undefined): Track => (t.group === group ? t : group === undefined ? ungrouped(t) : { ...t, group });

/**
 * Tracks put right: every track that is in a group stands after it, in the order they had, and what names no group of theirs, or puts a group in
 * another, goes. The same list if all is well.
 */
export function gathered(tracks: readonly Track[]): readonly Track[] {
  const groups = new Set(tracks.filter(isGroup).map(t => t.id));
  const tidy = tracks.map(t => (t.group !== undefined && (t.isGroup || !groups.has(t.group)) ? ungrouped(t) : t));
  const out = tidy.filter(t => t.group === undefined).flatMap(t => (t.isGroup ? [t, ...tidy.filter(x => x.group === t.id)] : [t]));
  return out.every((t, i) => t === tracks[i]) ? tracks : out;
}

/** The tracks that move, are copied and deleted together with one: a group's, and always itself first. */
export const blockOf = (s: Pick<Song, 'tracks'>, id: string): Track[] => s.tracks.filter(t => t.id === id || t.group === id);

/**
 * The song with a track between two others, which are next to each other once it is taken out; a group takes its tracks along. before: the one it
 * goes in front of, or undefined for the end; after: the one it goes behind. A track put among those of a group goes into it, and one put right
 * after its own group's last stays, unless it is to go out; put right after a group with no tracks it goes in too. A group put among those of another goes after them.
 */
export function placeTrack<S extends Pick<Song, 'tracks'>>(s: S, id: string, { after, before, out }: { after?: string; before?: string; out?: boolean }): S {
  const block = blockOf(s, id), [track] = block, rest = s.tracks.filter(t => !block.includes(t));
  if (!track) return s;
  const next = rest.find(t => t.id === before), prev = rest.find(t => t.id === after);
  let at = next ? rest.indexOf(next) : rest.length, group: string | undefined;
  if (track.isGroup) { while (rest[at]?.group !== undefined) at++; } else if (next?.group !== undefined) group = next.group;
  else if (!out && prev && (track.group === (prev.group ?? prev.id) || (prev.isGroup && !rest.some(t => t.group === prev.id)))) group = prev.group ?? prev.id;
  const placed = track.isGroup ? block : [inGroup(track, group)];
  const tracks = [...rest.slice(0, at), ...placed, ...rest.slice(at)];
  return tracks.every((t, i) => t === s.tracks[i]) ? s : { ...s, tracks };
}

/**
 * The song with a track one step up (−1) or down (1), as the keys and the menu move it. It steps into a group beside it, through it and out of it
 * again; groups that are folded, and those that a group passes, are stepped over whole. The song itself where there is no way to go.
 */
export function stepTrack<S extends Pick<Song, 'tracks'>>(s: S, id: string, by: 1 | -1, folded: (groupId: string) => boolean = () => false): S {
  const block = blockOf(s, id), [t] = block, at = s.tracks.indexOf(t);
  if (!t) return s;
  const beside = by < 0 ? s.tracks[at - 1] : s.tracks[at + block.length];
  // In a group's first or last place, a step leads out of it
  if (t.group !== undefined && (!beside || beside.id === t.group || (by > 0 && beside.group !== t.group))) {
    const rest = s.tracks.filter(x => x !== t), g = rest.findIndex(x => x.id === t.group);
    const to = by < 0 ? g : g + membersOf({ tracks: rest }, t.group).length + 1;
    return { ...s, tracks: [...rest.slice(0, to), ungrouped(t), ...rest.slice(to)] };
  }
  if (!beside) return s;
  const group = beside.group ?? (beside.isGroup ? beside.id : undefined);
  if (t.group === undefined && !t.isGroup && group !== undefined && !folded(group)) return joinGroup(s, id, group, by > 0);
  // Past its neighbour, or all of the group that is
  const passed = blockOf(s, t.group === undefined && group !== undefined ? group : beside.id), rest = s.tracks.filter(x => !block.includes(x));
  const to = by < 0 ? rest.indexOf(passed[0]) : rest.indexOf(passed[passed.length - 1]) + 1;
  return { ...s, tracks: [...rest.slice(0, to), ...block, ...rest.slice(to)] };
}

/** The song with a track in a group, as its last or first, or with undefined taken out of its group, to stand after it. */
export function joinGroup<S extends Pick<Song, 'tracks'>>(s: S, id: string, groupId: string | undefined, first = false): S {
  const t = s.tracks.find(x => x.id === id), beside = groupId ?? t?.group;
  if (!t || t.isGroup || beside === undefined || t.group === groupId || (groupId !== undefined && !s.tracks.some(x => x.id === groupId && x.isGroup))) return s;
  const rest = s.tracks.filter(x => x !== t), at = rest.findIndex(x => x.id === beside) + 1 + (first ? 0 : membersOf({ tracks: rest }, beside).length);
  return { ...s, tracks: [...rest.slice(0, at), inGroup(t, groupId), ...rest.slice(at)] };
}

/** The song without a group, whose tracks stay in its place, heard as they were without its volume and effects. */
export function ungroup<S extends Pick<Song, 'tracks'>>(s: S, groupId: string): S {
  if (!s.tracks.some(t => t.id === groupId && t.isGroup)) return s;
  return { ...s, tracks: s.tracks.filter(t => t.id !== groupId).map(t => (t.group === groupId ? ungrouped(t) : t)) };
}

/** Which tracks are heard while some are soloed: those, all in a soloed group, and the group of one, which its sound goes through. undefined while none is. */
export function soloedTracks(s: Pick<Song, 'tracks'>, counts: (t: Track) => boolean): ReadonlySet<string> | undefined {
  const solo = s.tracks.filter(t => t.solo && counts(t) && (!t.isGroup || s.tracks.some(x => x.group === t.id)));
  if (!solo.length) return undefined;
  const ids = new Set(solo.map(t => t.id)), groups = new Set(solo.filter(isGroup).map(t => t.id));
  for (const t of solo) if (t.group !== undefined) ids.add(t.group);
  for (const t of s.tracks) if (t.group !== undefined && groups.has(t.group)) ids.add(t.id);
  return ids;
}
