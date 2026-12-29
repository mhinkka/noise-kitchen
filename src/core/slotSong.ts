// Editing a clip of the grid as if it lay on a timeline: a song that is nothing but that clip on its track, from beat 0, and back into the real song
// what became of it. So the piano roll, Humanize and recording need not know of the grid. Pure rules. See decision 117.
import { removeSlots, slotPlace } from './launchGrid';
import { withPart } from './selectedPart';
import { updateTrack, type Clip, type Song } from './song';

/**
 * The song that an editor of the clip works on: its tempo and bars are those at the start of the real song, and it has no chords, as a clip of
 * the grid plays over any of them and is edited as it is written. undefined if the clip is not in the grid.
 */
export function slotSong(s: Song, clipId: string): Song | undefined {
  const at = slotPlace(s, clipId);
  if (!at) return undefined;
  const { chords: _c, keys: _k, tempos: _t, meters: _m, sections: _s, loop: _l, scenes: _g, part, ...plain } = s;
  return { ...plain, ...(part?.slot === clipId ? { part: { ...part, slot: undefined } } : {}), tracks: s.tracks.map(t => { const { slots: _slots, ...own } = t; return t.id === at.trackId ? { ...own, clips: [at.clip] } : own; }) };
}

/** The real song after a change of the song that slotSong gave: only what became of the clip, and the part selected in it, is taken over. */
export function changeInSlot(s: Song, clipId: string, fn: (own: Song) => Song): Song {
  const at = slotPlace(s, clipId), own = slotSong(s, clipId);
  if (!at || !own) return s;
  const next = fn(own);
  if (next === own) return s;
  const clip: Clip | undefined = next.tracks.find(t => t.id === at.trackId)?.clips.find(c => c.id === clipId);
  if (!clip) return removeSlots(s, [clipId]);
  const out = next.part === own.part ? s : withPart(s, next.part ? { ...next.part, slot: clipId } : null);
  return clip === at.clip ? out : updateTrack(out, at.trackId, t => ({ ...t, slots: { ...t.slots, [at.sceneId]: { ...clip, start: 0 } } }));
}

