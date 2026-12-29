// A repeating clip with all its rounds written out as notes, so that each round can be changed by itself. It plays exactly the same. Pure rules.
// Humanizing needs it: the same small mistakes in every round would sound like a machine too. See decision 101.
import { heardPitches, settled, writtenOver } from './chordFollow';
import { laneEvents, LANE_KINDS, MAX_LANE_POINTS, withLane } from './lanes';
import { holding, playingOnly } from './noteTakes';
import type { Clip, Note, Song, Track } from './song';
import { allClips } from './slots';
import { harmonyOf, heardClip } from './songPlayback';

/** The most notes that rounds are written out into; a clip with more goes on repeating. */
const MOST_NOTES = 10_000;
/** Beats of a round left over that are too few to count as one. */
const HAIR = 1e-6;
const tidy = (beat: number) => Math.round(beat * 1e6) / 1e6;

/** A clip as heard. origin: for each of its notes that a round repeats, the note of the first round. rounds: how many were written out, if any were. */
export interface WrittenOut { clip: Clip; origin: ReadonlyMap<Note, Note>; rounds?: number }

/**
 * A clip as heard (see heardClip), with its rounds written out if it repeats. Made longer, it repeats all of what is written now. Notes
 * that were never heard, as they lie outside the round, are left behind.
 */
export function writtenOut(s: Song, written: Clip): WrittenOut {
  const t = s.tracks.find(x => allClips(x).includes(written)), out = roundsWritten(s, t, playingOnly(written));
  if (!written.takes) return out;
  // The other takes too, as they repeat with it
  const { others } = written.takes, all = others.map(o => roundsWritten(s, t, holding(written, o)));
  if (out.rounds && all.some(x => !x.rounds)) return { clip: { ...heardClip(s, written), takes: written.takes }, origin: new Map() };
  return { ...out, clip: { ...out.clip, takes: { ...written.takes, others: out.rounds ? all.map(({ clip: { notes, lanes, follow } }, i) => ({ id: others[i].id, notes, ...(lanes ? { lanes } : {}), ...(follow ? { follow } : {}) })) : others } } };
}

/** The same for what one take plays. t: the track it is on. */
function roundsWritten(s: Song, t: Track | undefined, written: Clip): WrittenOut {
  const h = t && harmonyOf(s, t), clip = written.follow ? settled(written, h) : written, size = clip.loop, as = { clip, origin: new Map<Note, Note>() };
  if (clip.kind !== 'notes' || !size || size >= clip.length - HAIR) return as;
  const rounds = Math.ceil((clip.length - HAIR) / size), points = Math.max(0, ...LANE_KINDS.map(k => clip.lanes?.[k]?.length ?? 0));
  if (rounds * clip.notes.length > MOST_NOTES || rounds * (points + 1) > MAX_LANE_POINTS) return as;
  const notes: Note[] = [], origin = as.origin;
  // From what is written, as the timeline does: from what the first round is heard as, a chord may lie nearer in another octave. Unless notes that meet have become one
  const from = written.notes.length === clip.notes.length ? written : clip;
  for (let k = 0; k < rounds; k++) {
    const round = k * size, end = Math.min(round + size, clip.length), pitches = heardPitches(from, clip.start + round, h);
    clip.notes.forEach((n, i) => {
      const start = tidy(round + n.start), pitch = pitches ? pitches[i] : n.pitch;
      if (n.start < 0 || n.start >= size || start >= end || pitch < 0) return;
      const note = { ...n, pitch, start, length: Math.min(n.length, tidy(end - start)) };
      notes.push(note);
      origin.set(note, n);
    });
  }
  let out: Clip = { ...clip, notes, loop: clip.length };
  for (const kind of LANE_KINDS) {
    if (!clip.lanes?.[kind]) continue;
    const events = laneEvents([clip], kind, clip.start, clip.start + clip.length);
    out = withLane(out, kind, events.map(e => [tidy(e.beat - clip.start), e.value] as const));
  }
  if (clip.follow) {
    // What the notes of each round are written over: the chords there now, and those remembered where there is none
    const over = Array.from({ length: rounds }, (_, k) => clip.follow!.over.filter(c => c.beat < size).map(c => ({ ...c, beat: tidy(k * size + Math.max(0, c.beat)) }))).flat();
    const follow = { ...clip.follow, over };
    out = { ...out, follow: writtenOver({ ...out, follow }, follow.way, s) };
  }
  return { clip: out, origin, rounds };
}
