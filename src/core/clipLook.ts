// How a clip of notes looks on the timeline and in the grid: as its notes, or as the waves of the samples a MULTI plays for them (core/noteWave.ts), where
// the user chose that. Only a picture: it changes nothing that is heard, and each of linked clips has its own. See decision 131.
import { zoneAt } from './multi';
import { noteSoundOf, type NoteSound } from './noteWave';
import { allClips, mapClips } from './slots';
import type { Clip, Song, Track } from './song';

/** The two ways a clip of notes can look. */
export type ClipLook = 'notes' | 'waves';

/** Whether a sound can draw a clip as waves: some of its notes play a sample. */
const drawn = (sound: NoteSound | undefined, c: Clip) => !!sound && c.kind === 'notes' && c.notes.some(n => zoneAt(sound.multi, n.pitch));

/** The clips among these that can look both ways, on the timeline and in the grid. */
function bothWays(tracks: readonly Track[], ids: readonly string[]): Clip[] {
  return tracks.flatMap(t => {
    const clips = allClips(t).filter(c => ids.includes(c.id)), sound = clips.length ? noteSoundOf(t.instrument) : undefined;
    return clips.filter(c => drawn(sound, c));
  });
}

/** How a clip looks now, or the first of those selected that can look both ways if it cannot; undefined if none can. */
export function lookOf(s: Song, selected: readonly string[], clipId: string): ClipLook | undefined {
  const clips = bothWays(s.tracks, selected), c = clips.find(x => x.id === clipId) ?? clips[0];
  return c && (c.waves ? 'waves' : 'notes');
}

/** A clip without the choice of its look, which is of no matter to its sound. */
export const withoutLook = (c: Clip): Clip => { if (!c.waves) return c; const { waves: _waves, ...rest } = c; return rest; };

/** The song with clips shown one way. Those that can only look one way stay as they are. */
export function showClips(s: Song, ids: readonly string[], look: ClipLook): Song {
  const change = new Set(bothWays(s.tracks, ids).filter(c => !!c.waves !== (look === 'waves')));
  return change.size ? { ...s, tracks: s.tracks.map(t => mapClips(t, c => (!change.has(c) ? c : look === 'waves' ? { ...c, waves: true } : withoutLook(c)))) } : s;
}
