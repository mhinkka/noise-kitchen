// Writing what was heard in a recording, its melody, drums or bass, on a track of its own below it, so that both can be heard together and compared.
import type { WrittenNotes } from './melodyBeats';
import { clipOverRecording } from './melodyBeats';
import { addTrack, moveTrack, putClip, renameTrack, type Clip, type Song } from './song';
import type { Patch } from './types';

/** The song with a clip of notes on a new track right under another, which has this name; track is what was made. */
export function withTrackUnder(s: Song, above: string, clip: Clip, name: string, instrument: Patch, palette: readonly string[]): { song: Song; track: string } {
  const added = addTrack(s, instrument, palette), track = added.tracks[added.tracks.length - 1].id;
  return { song: putClip(renameTrack(moveTrack(added, track, s.tracks.findIndex(t => t.id === above) + 1), track, name), track, clip), track };
}

/** The song with a new track for what was heard in a clip's recording, named after it; track and clip are what was made. Undefined if the clip is gone, or plays none of the notes. */
export function withHeardTrack(s: Song, clipId: string, heard: WrittenNotes, name: string, instrument: Patch, palette: readonly string[]): { song: Song; track: string; clip: string; notes: number } | undefined {
  const at = s.tracks.findIndex(t => t.clips.some(c => c.id === clipId)), clip = at < 0 ? undefined : clipOverRecording(s.tracks[at].clips.find(c => c.id === clipId)!, heard, s);
  if (!clip) return undefined;
  return { ...withTrackUnder(s, s.tracks[at].id, clip, name, instrument, palette), clip: clip.id, notes: clip.notes.length };
}
