// Making a track group: the track that others go through, with an instrument that passes their sound on. The rules of groups are in core/groups.ts.
import { CABLE_COLORS } from './cableColors';
import { groupsOf, inGroup } from './groups';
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
