// Making a track group: the track that others go through, with an instrument that passes their sound on. The rules of groups are in core/groups.ts.
import { CABLE_COLORS } from './cableColors';
import { groupsOf, inGroup, membersOf } from './groups';
import { makeModule, uid } from './patch';
import { trackName, type Song, type Track } from './song';
import type { Patch } from './types';

/** What a group's instrument is called, and so a group without a name of its own. */
const GROUP = 'Group';

/** The instrument of a new group: RETURN straight into AUDIO, as loud as the tracks are, with room for effects between. */
export function groupInstrument(): Patch {
  const from = makeModule('return'), to = makeModule('audio', undefined, { vol: 1 });
  return {
    name: GROUP,
    desc: 'The sound of all tracks in a **group** comes in at RETURN and goes out at AUDIO.\n\nPut an effect between the two, such as COMP or EQ, and it works on all of them together. The volume, pan, mute, solo and sends of the group are shared too.',
    modules: [from, to],
    cables: (['l', 'r'] as const).map((p, i) => ({ id: uid('c'), color: CABLE_COLORS[i], from: { m: from.id, p }, to: { m: to.id, p } })),
  };
}

/** The song with a new group in the place of a track, which is in it. The song itself if the track is a group or in one. palette: the colours tracks take in turn. */
export function makeGroup(s: Song, trackId: string, palette: readonly string[] = CABLE_COLORS): Song {
  const at = s.tracks.findIndex(t => t.id === trackId), t = s.tracks[at];
  if (!t || t.isGroup || t.group !== undefined) return s;
  const taken = new Set(s.tracks.map(trackName));
  let n = 1;
  while (taken.has(n > 1 ? `${GROUP} ${n}` : GROUP)) n++;
  const group: Track = {
    id: uid('track'), ...(n > 1 ? { name: `${GROUP} ${n}` } : {}), color: palette[(s.tracks.length + groupsOf(s).length) % palette.length],
    instrument: groupInstrument(), clips: [], vol: 1, pan: 0, isGroup: true,
  };
  return { ...s, tracks: [...s.tracks.slice(0, at), group, inGroup(t, group.id), ...s.tracks.slice(at + 1)] };
}

/** Whether a track dropped on another is grouped with it: neither with itself or its own group, nor where both are in one already. A group is in no other. */
export function canGroupOnto(s: Pick<Song, 'tracks'>, id: string, ontoId: string): boolean {
  const t = s.tracks.find(x => x.id === id), onto = s.tracks.find(x => x.id === ontoId);
  return !!t && !!onto && t !== onto && !t.isGroup && (t.group === undefined || t.group !== (onto.isGroup ? onto.id : onto.group));
}

/** The song with a track grouped with the one it is dropped on: last in it if that is a group, right after it in its group if it is in one, or else in a new group of the two. */
export function groupOnto(s: Song, id: string, ontoId: string, palette?: readonly string[]): Song {
  if (!canGroupOnto(s, id, ontoId)) return s;
  const track = s.tracks.find(t => t.id === id)!, made = makeGroup({ ...s, tracks: s.tracks.filter(t => t !== track) }, ontoId, palette);
  const onto = made.tracks.find(t => t.id === ontoId)!, group = onto.isGroup ? onto.id : onto.group;
  const at = made.tracks.indexOf(onto.isGroup ? membersOf(made, onto.id).at(-1) ?? onto : onto) + 1;
  return { ...made, tracks: [...made.tracks.slice(0, at), inGroup(track, group), ...made.tracks.slice(at)] };
}
