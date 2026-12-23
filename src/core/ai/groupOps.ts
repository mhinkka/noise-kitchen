// The assistant's operations for groups of tracks (part of edit_song): putting tracks in a new group, into one that is there or out of it, and
// taking a group away while its tracks stay. The rules are in core/groups.ts and core/groupTrack.ts.
import { isGroup, joinGroup, membersOf, ungroup } from '../groups';
import { makeGroup } from '../groupTrack';
import { MAX_INSTRUMENT_NAME } from '../instrumentInfo';
import { addedTrack, renameTrack, trackName, type Song, type Track } from '../song';
import type { Fields } from './opFields';
import { ToolInputError, trackIn } from './toolInput';

/** The names of these operations. */
export const GROUP_OPS = ['groupTracks', 'setGroup', 'ungroup'] as const;
/** One of them. */
export type GroupOp = typeof GROUP_OPS[number];
/** Whether an operation is one of them. */
export const isGroupOp = (op: string): op is GroupOp => (GROUP_OPS as readonly string[]).includes(op);

/** What one of these did: the song after it, in the user's words what was done and to which track, and the group it made. */
export interface GroupOpDone { song: Song; text: string; track?: string; made?: Track }

const quote = (t: Track) => `“${trackName(t)}”`;

/** The group named in a field. */
function groupIn(s: Song, name: string): Track {
  const g = trackIn(s, name);
  if (!isGroup(g)) throw new ToolInputError(`${quote(g)} is not a group. groupTracks makes one of tracks.`);
  return g;
}

/** The tracks to put in a group or take out of one, in the order of the song. */
function tracksIn(s: Song, f: Fields): Track[] {
  const named = new Set(f.strings('tracks').map(k => trackIn(s, k)));
  if (!named.size) throw new ToolInputError('“tracks” must name at least one track.');
  const group = [...named].find(isGroup);
  if (group) throw new ToolInputError(`${quote(group)} is a group, and a group cannot be in another. Name its tracks instead.`);
  return s.tracks.filter(t => named.has(t));
}

/** “Bass” and “Drums”, or how many there are of more. */
const listed = (tracks: readonly Track[]) => (tracks.length > 3 ? `${tracks.length} tracks` : tracks.map(quote).join(' and '));

/** Applies one of these. palette: the colours new tracks take in turn. */
export function applyGroupOp(s: Song, op: GroupOp, f: Fields, palette: readonly string[]): GroupOpDone {
  if (op === 'ungroup') {
    const g = groupIn(s, f.str('group'));
    return { song: ungroup(s, g.id), text: `Dissolved the group ${quote(g)}, keeping its tracks` };
  }
  const tracks = tracksIn(s, f);
  if (op === 'setGroup') {
    const name = f.str('group');
    if (name.trim().toLowerCase() === 'none') {
      // From the last, as each comes to stand right after its group
      const song = [...tracks].reverse().reduce((x, t) => joinGroup(x, t.id, undefined), s);
      return { song, text: `Took ${listed(tracks)} out of ${tracks.length > 1 ? 'their' : 'its'} group`, ...(tracks.length === 1 ? { track: tracks[0].id } : {}) };
    }
    const g = groupIn(s, name);
    return { song: tracks.reduce((x, t) => joinGroup(x, t.id, g.id), s), text: `Put ${listed(tracks)} into the group ${quote(g)}`, track: g.id };
  }
  const name = f.optStr('name')?.trim().slice(0, MAX_INSTRUMENT_NAME), [first, ...others] = tracks;
  const free = joinGroup(s, first.id, undefined), started = makeGroup(free, first.id, palette), { id } = addedTrack(free, started)!;
  const all = others.reduce((x, t) => joinGroup(x, t.id, id), started), song = name ? renameTrack(all, id, name) : all;
  const made = song.tracks.find(t => t.id === id)!;
  return { song, text: `Made the group ${quote(made)} of ${listed(membersOf(song, id))}`, track: id, made };
}
