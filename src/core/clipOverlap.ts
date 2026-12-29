// What to do with clips that were put on top of others on their track: merge them, make the others start later, or fade recordings into each other.
// Pure rules; ui/tracks/overlapDialog.tsx asks which. "On top" are the clips the user just put down, given by their ids.
import { isAudioClip } from './audioClips';
import { laneEvents, LANE_KINDS, withLane, type LanePoint } from './lanes';
import { withFades } from './clipFades';
import { putClip, type Clip, type Note, type Song } from './song';
import { secondsBetween } from './songTime';
import { canStack } from './takePicking';
import { writtenOver, type Harmony } from './chordFollow';
import { harmonyOf, notesStarting } from './songPlayback';
import type { PlacedClip } from './timeline';

/** Slack for clips that only touch. */
const HAIR = 1e-6;
const tidy = (beat: number) => Math.round(beat * 1e6) / 1e6;
const endOf = (c: Clip) => c.start + c.length;
const overlap = (a: Clip, b: Clip) => a.start < endOf(b) - HAIR && b.start < endOf(a) - HAIR;

/** The clips that lie under the ones put on top. */
export const clipsUnder = (s: Song, top: readonly string[]): PlacedClip[] =>
  s.tracks.flatMap(t => {
    const over = t.clips.filter(c => top.includes(c.id));
    return t.clips.filter(c => !over.includes(c) && over.some(o => overlap(o, c))).map(clip => ({ trackId: t.id, clip }));
  });

/** Recordings that overlap on their track, at least one of each two on top, the earlier first. One that lies wholly within another has no end to fade over. */
const recordingsMeeting = (s: Song, top: readonly string[]) =>
  s.tracks.flatMap(t => {
    const clips = t.clips.filter(isAudioClip);
    return clips.flatMap(a => clips.filter(b => (top.includes(a.id) || top.includes(b.id)) && overlap(a, b) && a.start < b.start - HAIR && endOf(a) < endOf(b) - HAIR)
      .map(b => ({ trackId: t.id, a, b })));
  });

/** What can be done about clips on top of others, besides moving those later. */
export interface OverlapWays { merge: boolean; takes: boolean; crossfade: boolean; /** Leaving them: not where all are recordings, of which one plays at a time. */ keep: boolean }

/** Which of these there are: merging works on notes, a crossfade on recordings, and takes on either. See decisions 223 and 225. */
export function overlapWays(s: Song, top: readonly string[]): OverlapWays {
  const merge = s.tracks.some(t => {
    const over = t.clips.filter(c => top.includes(c.id) && !isAudioClip(c));
    return t.clips.some(c => !top.includes(c.id) && !isAudioClip(c) && over.some(o => overlap(o, c)));
  });
  const takes = canStack(s, top), notes = s.tracks.some(t => t.clips.some(c => top.includes(c.id) && t.clips.some(x => !top.includes(x.id) && overlap(x, c) && !(isAudioClip(c) && isAudioClip(x)))));
  return { merge, takes, crossfade: recordingsMeeting(s, top).length > 0, keep: !takes || notes };
}

/** The song with recordings that overlap fading into each other: the earlier out and the later in, for as long as they overlap. */
export function crossfadeOverlaps(s: Song, top: readonly string[]): Song {
  return recordingsMeeting(s, top).reduce((x, { trackId, a, b }) => {
    const secs = secondsBetween(s, b.start, endOf(a)), now = (id: string) => x.tracks.find(t => t.id === trackId)!.clips.find(c => c.id === id)!;
    const faded = [withFades(now(a.id), { out: secs }), withFades(now(b.id), { in: secs })];
    return faded.reduce((y, c) => putClip(y, trackId, c), x);
  }, s);
}

/**
 * One clip that sounds as these do together, under the id of the first. Repeats are written out, and what a clip did not
 * play is left out, as the new clip might reach there. A note that several have at the same place is kept once.
 * harmony: what those that follow the chords follow. If one does, so does the clip made, in the same way.
 */
export function mergedClip(clips: readonly Clip[], harmony?: Harmony): Clip {
  const start = Math.min(...clips.map(c => c.start)), end = Math.max(...clips.map(endOf));
  const notes = new Map<string, Note>();
  for (const n of notesStarting(clips, start, end, harmony)) {
    const at = tidy(n.start - start), key = `${n.pitch}:${at}`, length = tidy(n.end - n.start), same = notes.get(key);
    notes.set(key, { pitch: n.pitch, start: at, length: Math.max(length, same?.length ?? 0), vel: Math.max(n.vel, same?.vel ?? 0) });
  }
  const follow = clips.find(c => c.follow)?.follow;
  const plain: Clip = { id: clips[0].id, kind: 'notes', start, length: end - start, notes: [...notes.values()] };
  const one: Clip = follow ? { ...plain, follow: writtenOver(plain, follow.way, harmony ?? {}) } : plain;
  return LANE_KINDS.reduce((c, k) => {
    // Of several values on one beat, the last is the one that lasts
    const points = new Map(laneEvents(clips, k, start, end).map(e => [tidy(e.beat - start), e.value]));
    return points.size ? withLane(c, k, [...points].map((p): LanePoint => p)) : c;
  }, one);
}

/** The song with the clips on top, and those under them, made into one clip wherever they meet. Recordings are not merged: they play over each other. */
export function mergeOverlaps(s: Song, top: readonly string[]): Song {
  const under = clipsUnder(s, top).map(p => p.clip);
  if (!under.length) return s;
  return {
    ...s, tracks: s.tracks.map(t => {
      const over = t.clips.filter(c => top.includes(c.id) && !isAudioClip(c)), below = t.clips.filter(c => under.includes(c) && !isAudioClip(c));
      if (!below.length) return t;
      let clips = t.clips;
      const left = new Set(over);
      for (const first of over) {
        if (!left.delete(first)) continue;
        // From one clip to those it meets, and on, until nothing more hangs together
        const group = [first];
        for (const c of group) {
          for (const x of top.includes(c.id) ? below : over) if (!group.includes(x) && overlap(c, x)) { group.push(x); left.delete(x); }
        }
        if (group.length > 1) clips = [...clips.filter(c => !group.includes(c)), mergedClip(group, harmonyOf(s, t))];
      }
      return { ...t, clips };
    }),
  };
}

/**
 * The song with the clips under the ones on top starting where those end. Clips that would then be in their way start
 * later too, so that all keep their order; clips that overlapped each other before may still do so.
 */
export function pushOverlaps(s: Song, top: readonly string[]): Song {
  if (!clipsUnder(s, top).length) return s;
  return {
    ...s, tracks: s.tracks.map(t => {
      const over = t.clips.filter(c => top.includes(c.id)), moved = new Map<Clip, Clip>();
      if (!over.length) return t;
      for (const c of t.clips.filter(x => !over.includes(x)).sort((a, b) => a.start - b.start)) {
        const inWay = [...over, ...[...moved].filter(([was]) => !overlap(was, c)).map(([, now]) => now)];
        let at = c;
        for (let hit; (hit = inWay.filter(x => overlap(x, at))).length;) at = { ...c, start: Math.max(...hit.map(endOf)) };
        if (at !== c) moved.set(c, at);
      }
      return moved.size ? { ...t, clips: t.clips.map(c => moved.get(c) ?? c) } : t;
    }),
  };
}
