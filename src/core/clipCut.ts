// Cutting clips: what a stretch of the song holds of a clip, and splitting clips in two at a beat. The pieces play what the clip played.
// Rearranging a song (core/rearrange.ts) cuts by the same rules. See decisions 63 and 76.
import { isAudioClip } from './audioClips';
import { settled, writtenOver } from './chordFollow';
import { withFades } from './clipFades';
import { everyTake, noteTakesIn } from './noteTakes';
import { uid } from './patch';
import { MIN_LENGTH, type Clip, type Note, type Song, type Track } from './song';
import { harmonyOf, playsDrums } from './songPlayback';
import { resizeClip, snapTo, stepAt, type Grid } from './timeline';

/** Slack for comparing beats, which adding and taking away leaves crumbs on. */
const HAIR = 1e-6;
const tidy = (beat: number) => Math.round(beat * 1e6) / 1e6;
const near = (a: number, b: number) => Math.abs(a - b) < HAIR;
/** How much of a note must be left after a cut for it to start again there, in beats. */
const GOES_ON = 1;

/** One round of a repeating clip as a clip of its own, that plays the same. */
function roundOf({ loop, link: _link, ...c }: Clip, k: number): Clip {
  const start = c.start + k * loop!;
  return { ...c, start: tidy(start), length: tidy(Math.min(loop!, c.start + c.length - start)) };
}

/** The clip from a beat inside it on: one clip, or two where a repeating clip is cut within a round that cannot simply be turned. */
function fromBeat(c: Clip, beat: number): Clip[] {
  const by = beat - c.start, { loop } = c;
  if (!loop) return [resizeClip(c, 'start', beat, 0)];
  const k = Math.floor(by / loop + HAIR), within = by - k * loop;
  const later = (n: number): Clip[] => {
    const start = tidy(c.start + n * loop), length = tidy(c.start + c.length - start);
    return length >= MIN_LENGTH ? [{ ...c, start, length }] : [];
  };
  if (within < HAIR) return later(k);
  // Turning the round moves its end, which would cut notes that sound there, in every round to come. A recording cannot be turned at all
  const over = noteTakesIn(c).some(({ notes }) => notes.some(n => n.start >= 0 && n.start < within - HAIR && n.start + n.length > within + HAIR));
  if (!over && !isAudioClip(c)) return [resizeClip(c, 'start', beat, 0)];
  return [resizeClip(roundOf(c, k), 'start', beat, 0), ...later(k + 1)];
}

/**
 * A clip whose start was cut off, with the notes that sounded across the cut starting again there if enough of them is left. What is
 * left of them before the cut ends at it, so that making the clip longer again brings back the whole note.
 */
function heldOver(c: Clip, s: Song, t: Track): Clip {
  const goesOn = (n: Note) => n.start < -HAIR && n.start + n.length >= GOES_ON && !c.notes.some(x => x.pitch === n.pitch && near(x.start, 0));
  if (!c.notes.some(goesOn)) return c;
  // A following note goes by the chord where it starts, which is now another: so first write the notes down as they are heard
  const harmony = harmonyOf(s, t), heard = settled(c, harmony);
  const notes = heard.notes.flatMap(n => (goesOn(n) ? [{ ...n, length: tidy(-n.start) }, { ...n, start: 0, length: tidy(n.start + n.length) }] : [n]));
  const next = { ...heard, notes };
  return heard.follow && harmony ? { ...next, follow: writtenOver(next, heard.follow.way, harmony) } : next;
}

/**
 * What a stretch of the song holds of a clip, still in the clip's old place: nothing, the clip itself, or what is left of it after cutting.
 * drums: the track plays them, so that no note starts again at a cut. A recording fades only at the ends it had before.
 */
export function clipWithin(c: Clip, { from, to }: { from: number; to: number }, s: Song, t: Track, drums = playsDrums(t.instrument)): Clip[] {
  const end = c.start + c.length;
  if (Math.min(end, to) - Math.max(c.start, from) < MIN_LENGTH) return [];
  const cutEnd = end > to + HAIR, cutStart = c.start < from - HAIR, short = cutEnd ? resizeClip(c, 'end', to, 0) : c;
  const parts = cutStart ? fromBeat(short, from).map(x => (near(x.start, from) && !x.loop && !drums ? everyTake(x, y => heldOver(y, s, t)) : x)) : [short];
  return parts.map((x, i) => withFades(x, { ...(cutStart || i > 0 ? { in: 0 } : {}), ...(cutEnd || i < parts.length - 1 ? { out: 0 } : {}) }));
}

/** Whether a clip can be split at a beat: it must be inside, with room for a clip at both sides. */
export const splitsAt = (c: Clip, beat: number) => beat - c.start >= MIN_LENGTH && c.start + c.length - beat >= MIN_LENGTH;

/** Finer and finer grids tried for a place inside a clip that is shorter than a step of the timeline's grid, in beats. */
const FINER = [1, 0.25, 0];

/** The place nearest to a beat where some clip can be split: on the grid if that is inside it, or on a finer one. */
export function splitPlace(clips: readonly Clip[], beat: number, grid: Grid): number | undefined {
  const step = stepAt(beat, grid);
  return (grid ? [grid, ...FINER.filter(g => g < step)] : [0]).map(g => snapTo(beat, g)).find(b => clips.some(c => splitsAt(c, b)));
}

/**
 * The song with the clips of these ids split at a beat, where it is inside them, and the ids of the parts after it. The first part keeps
 * the clip's id. A repeating clip cut within a round leaves three: the rest of that round cannot be a part of the repeats after it.
 */
export function splitClips(s: Song, ids: readonly string[], beat: number): { song: Song; after: string[] } {
  const after: string[] = [];
  const tracks = s.tracks.map(t => {
    if (!t.clips.some(c => ids.includes(c.id) && splitsAt(c, beat))) return t;
    const clips = t.clips.flatMap(c => {
      if (!ids.includes(c.id) || !splitsAt(c, beat)) return [c];
      const rest = clipWithin(c, { from: beat, to: Infinity }, s, t).map(x => ({ ...x, id: uid('clip') }));
      after.push(...rest.map(x => x.id));
      return [...clipWithin(c, { from: 0, to: beat }, s, t), ...rest];
    });
    return { ...t, clips };
  });
  return after.length ? { song: { ...s, tracks }, after } : { song: s, after };
}
