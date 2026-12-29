// Punch-in recording: recording only within a stretch of the song, while the song plays from a little before it to after it. What the track
// played there gives way to what is recorded. Pure rules; ui/useRecording.ts carries them out. See decision 109.
import { isAudioClip } from './audioClips';
import { barAt, barOf } from './bars';
import { clipWithin } from './clipCut';
import type { BeatRange } from './passage';
import { MIN_LENGTH, type Clip, type Note, type Song, type Track } from './song';
import { writtenOut } from './writtenOut';

/** How many bars are played before the stretch, to play along to. */
export const LEAD_BARS = 2;
/** Slack for comparing beats. */
const HAIR = 1e-6;
const tidy = (beat: number) => Math.round(beat * 1e6) / 1e6;

/** The stretch that is recorded: the one marked for the loop, whether it loops or not. Undefined where none is marked. */
export const punchRange = (s: Song): BeatRange | undefined => (s.loop ? { from: s.loop.start, to: s.loop.end } : undefined);

/** Where the song starts playing to record a stretch: some bars before it, wherever the playhead is, or the wait could be long. */
export const leadInFrom = (s: Song, range: BeatRange): number => barOf(s, Math.max(0, barAt(s, range.from).index - LEAD_BARS)).start;

const overlaps = (c: Clip, r: BeatRange) => Math.min(c.start + c.length, r.to) - Math.max(c.start, r.from) > HAIR;
const withClips = (s: Song, trackId: string, change: (t: Track) => Clip[]): Song => {
  const t = s.tracks.find(x => x.id === trackId);
  if (!t) return s;
  const clips = change(t);
  return clips.length === t.clips.length && clips.every((c, i) => c === t.clips[i]) ? s : { ...s, tracks: s.tracks.map(x => (x === t ? { ...t, clips } : x)) };
};

/** Notes without those that start in a stretch, in beats of their clip; one that sounds into it ends there. */
export const cleared = (notes: readonly Note[], { from, to }: BeatRange): Note[] => notes.flatMap(n => {
  if (n.start >= to - HAIR || n.start + n.length <= from + HAIR) return [n];
  return n.start < from - HAIR ? [{ ...n, length: tidy(from - n.start) }] : [];
});

/**
 * The song without the notes that a track starts in a stretch; one that sounds into it ends there. The clips stay, for new notes to go into,
 * and one that repeats is written out, so that its other rounds keep their notes.
 */
export function notesOut(s: Song, trackId: string, range: BeatRange): Song {
  return withClips(s, trackId, t => t.clips.map(c => {
    if (isAudioClip(c) || !overlaps(c, range)) return c;
    const { clip } = writtenOut(s, c);
    if (clip.loop && clip.loop < clip.length - HAIR) return c; // too many notes to write out
    const notes = cleared(clip.notes, { from: range.from - clip.start, to: range.to - clip.start });
    return notes.length === clip.notes.length && notes.every((n, i) => n === clip.notes[i]) ? c : { ...clip, notes };
  }));
}

/** The song with a track's recordings silent in a stretch, for playing only: they are cut in pieces. */
export function takesOut(s: Song, trackId: string, range: BeatRange): Song {
  return withClips(s, trackId, t => t.clips.flatMap(c => {
    if (!isAudioClip(c) || Math.min(c.start + c.length, range.to) - Math.max(c.start, range.from) < MIN_LENGTH) return [c];
    return [...clipWithin(c, { from: -Infinity, to: range.from }, s, t), ...clipWithin(c, { from: range.to, to: Infinity }, s, t)];
  }));
}
