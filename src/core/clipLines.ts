// The changes that the lines of a track's knobs make under its clips: which knobs move there, and taking such a change away, as if the knob had not been
// touched during the clip. The lines belong to the track, along the song (core/automation.ts); a clip only says which stretch of them is meant.
import { lineAt, type Line } from './automation';
import { MASTER, masterLine } from './mixLines';
import { toNorm } from './params';
import { rearrangedLine } from './rearrange';
import type { Song } from './song';
import { placedClips } from './timeline';
import { knobKey, lineAtPlace, linesOfTrack, ownValueOf, putLine, type KnobPlace, type TrackLine } from './trackLines';
import type { ParamDef } from './types';

/** Slack for comparing beats, and how far a knob must travel for it to count as a change. */
const HAIR = 1e-6, SAME = 1e-4;
/** A stretch of the song, in beats. */
interface Span { start: number; end: number }
const at = (beat: number) => (p: Line[number]) => Math.abs(p[0] - beat) < HAIR;

/** Whether a line changes the knob within a stretch. A jump right at its end is a matter of what comes next. */
export function changesIn(points: Line, pd: ParamDef, { start, end }: Span): boolean {
  const values = [lineAt(points, pd, start + HAIR / 2), ...points.filter(([b]) => b > start + HAIR && b < end - HAIR).map(p => p[1]), points.find(at(end))?.[1] ?? lineAt(points, pd, end)].map(v => toNorm(pd, v));
  return Math.max(...values) - Math.min(...values) > SAME;
}

/**
 * A line without its changes in a stretch: the knob stays there as it was just before. What is around the stretch goes on as it did, but where nothing
 * comes later, the knob does not go back to where the change left it. own: the knob's own value; a line that is left with only that is none.
 */
export function withoutChanges(points: Line, pd: ParamDef, { start, end }: Span, own: number): Line {
  const before = start > HAIR ? [{ at: 0, end: start, from: 0, to: start }] : [];
  const goesOn = points.some(([b]) => b > end + HAIR) || points.filter(at(end)).length > 1;
  const left = rearrangedLine(points, pd, goesOn ? [...before, { at: start, end, to: 0 }, { at: end, end: Infinity, from: end, to: Infinity }] : before);
  return left.every(p => Math.abs(toNorm(pd, p[1]) - toNorm(pd, own)) < SAME) ? [] : left;
}

/** A knob that changes under some clips, and the track it is of. */
export interface ChangedKnob { trackId: string; line: TrackLine }

/** The knobs that change under these clips, by track and in the order of its lines. withMaster: the master volume too, though it is of no track. */
export function changedKnobs(s: Song, clipIds: readonly string[], withMaster = false): ChangedKnob[] {
  const placed = placedClips(s, clipIds), master = withMaster ? masterLine(s) : undefined;
  return s.tracks.filter(t => placed.some(p => p.trackId === t.id)).flatMap(t => [...linesOfTrack(t), ...(master ? [master] : [])]
    .filter(l => placed.some(p => p.trackId === t.id && changesIn(l.points, l.pd, { start: p.clip.start, end: p.clip.start + p.clip.length })))
    .map(line => ({ trackId: t.id, line })));
}

/** Whether two places are the same knob. */
const same = (a: KnobPlace, b: KnobPlace) => knobKey(a) === knobKey(b);

/** The song without the changes of knobs under these clips. only: the knob meant, or every one of them. */
export function withoutKnobChanges(s: Song, clipIds: readonly string[], only?: { trackId: string; place: KnobPlace }): Song {
  return changedKnobs(s, clipIds, only?.place.module === MASTER).filter(k => !only || (k.trackId === only.trackId && same(k.line, only.place))).reduce((song, { trackId, line }) => {
    const track = s.tracks.find(t => t.id === trackId)!, own = ownValueOf(s, track, line);
    return placedClips(s, clipIds).filter(p => p.trackId === trackId).reduce((x, { clip }) => {
      const points = lineAtPlace(x, trackId, line), span = { start: clip.start, end: clip.start + clip.length };
      return points && changesIn(points, line.pd, span) ? putLine(x, trackId, line, withoutChanges(points, line.pd, span, own)) : x;
    }, song);
  }, s);
}
