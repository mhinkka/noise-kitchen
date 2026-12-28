// Notes of a stretch of a clip, copied and pasted. They are copied as a clip that holds only them, so that they can be pasted into another clip, and on a
// track or in another browser as any clip can (core/trackCopy.ts). Pure rules; ui/roll/useNoteClipboard.ts offers them. See decision 189.
import { isPlayed, playedBeats } from './notes';
import { rangeOfNotes, type BeatRange } from './passage';
import { makeClip, type Clip, type Note } from './song';
import type { ThingOf } from './pasted';
import type { Grid } from './timeline';

/** The notes that start in a stretch: one that only sounds into it belongs to what is before. */
export const notesFrom = (notes: readonly Note[], { from, to }: BeatRange): Note[] => notes.filter(n => n.start >= from - 1e-6 && n.start < to - 1e-6);

/** The stretch to copy notes with, which keeps their place in it: the chosen beats if all are in those, or else from the step the first is on. */
export const copyFrame = (clip: Clip, notes: readonly Note[], chosen: BeatRange | undefined, grid: Grid): BeatRange | undefined =>
  (chosen && notesFrom(notes, chosen).length === notes.length ? chosen : rangeOfNotes(clip, notes, grid));

/** A copy of the notes that start in a stretch of a clip: a clip as long as the stretch, or null without notes. */
export function copyOfNotes(notes: readonly Note[], range: BeatRange): ThingOf<'clips'> | null {
  const own = notesFrom(notes, range);
  return own.length ? { kind: 'clips', rows: [[makeClip(0, range.to - range.from, own.map(n => ({ ...n, start: Math.max(0, +(n.start - range.from).toFixed(6)) })))]] } : null;
}

/** The notes of copied clips, in beats from the start of the first, as their first round plays them. Recordings have none. */
export function notesOfCopy({ rows }: ThingOf<'clips'>): Note[] {
  const clips = rows.flat(), first = Math.min(...clips.map(c => c.start));
  return clips.filter(c => c.kind !== 'audio').flatMap(c => c.notes.filter(n => isPlayed(c, n)).map(n => ({ ...n, start: +(n.start + c.start - first).toFixed(6) })));
}

/** What pasting notes at a beat of a clip changes. out: those there already on the same pitch and beat, which would only sound double; into: the pasted ones, without those after the end of what the clip plays. */
export function pastedNotes(clip: Clip, notes: readonly Note[], at: number): { out: Note[]; into: Note[] } {
  const into = notes.map(n => ({ ...n, start: +(n.start + at).toFixed(6) })).filter(n => n.start < playedBeats(clip) - 1e-6);
  return { into, out: clip.notes.filter(o => into.some(n => n.pitch === o.pitch && Math.abs(n.start - o.start) < 1e-3)) };
}
