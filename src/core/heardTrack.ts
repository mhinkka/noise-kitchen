// Writing the melody of a recording on a track of its own, below the recording, so that both can be heard together and compared.
import type { Melody } from './analysis/melody';
import { clipOverRecording } from './melodyBeats';
import { addTrack, moveTrack, putClip, renameTrack, type Song } from './song';
import type { Patch } from './types';

/** The song with a new track for the melody in a clip's recording, named after it; track and clip are what was made. Undefined if the clip is gone, or plays none of the notes. */
export function withMelodyTrack(s: Song, clipId: string, melody: Melody, name: string, instrument: Patch, palette: readonly string[]): { song: Song; track: string; clip: string; notes: number } | undefined {
  const at = s.tracks.findIndex(t => t.clips.some(c => c.id === clipId)), clip = at < 0 ? undefined : clipOverRecording(s.tracks[at].clips.find(c => c.id === clipId)!, melody, s);
  if (!clip) return undefined;
  const added = addTrack(s, instrument, palette), track = added.tracks[added.tracks.length - 1].id;
  return { song: putClip(renameTrack(moveTrack(added, track, at + 1), track, name), track, clip), track, clip: clip.id, notes: clip.notes.length };
}
