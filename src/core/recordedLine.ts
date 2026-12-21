// Writing a recorded movement of a knob into its line: the movement is thinned to a handful of points, and takes the place of what the
// line had there. audio/knobRecorder.ts follows the movement.
import { lineAt, stepped, type Line } from './automation';
import type { LanePoint } from './lanes';
import { toNorm } from './params';
import type { Song } from './song';
import { lineAtPlace, putLine, type KnobPlace } from './trackLines';
import type { ParamDef } from './types';

/** How far a thinned line may be from the movement, in knob travel: too little to hear or to see on a knob. */
const CLOSE = 0.008;
/** Values nearer than this are the same, in knob travel. */
const SAME = 1e-4;

/**
 * A movement with only the points that shape it. A switch or a knob with steps keeps each change; of any other, those are left out that a
 * straight line comes close enough to (Douglas and Peucker's way, measured up and down, as a line has one value at a beat).
 */
export function thinLine(points: Line, pd: ParamDef): Line {
  if (stepped(pd)) return points.filter((p, i) => !i || p[1] !== points[i - 1][1]);
  if (points.length < 3) return points;
  const y = points.map(p => toNorm(pd, p[1])), keep = new Set([0, points.length - 1]), spans: [number, number][] = [[0, points.length - 1]];
  for (let span = spans.pop(); span; span = spans.pop()) {
    const [a, b] = span, long = points[b][0] - points[a][0];
    let worst = CLOSE, at = -1;
    for (let i = a + 1; i < b; i++) {
      const far = Math.abs(y[i] - y[a] - (long ? (y[b] - y[a]) * (points[i][0] - points[a][0]) / long : 0));
      if (far > worst) { worst = far; at = i; }
    }
    if (at >= 0) { keep.add(at); spans.push([a, at], [at, b]); }
  }
  return points.filter((_, i) => keep.has(i));
}

/**
 * A line with a movement in place of what it had from the movement's first point to its last. Around it the line stays as it was, with a
 * jump where the hand took hold and let go. A switch or a knob with steps stays where it was left until the line's next point instead, as does any with `stays`.
 */
export function withMovement(line: Line, moved: Line, pd: ParamDef, stays = stepped(pd)): Line {
  if (!moved.length) return line;
  const from = moved[0], to = moved[moved.length - 1], differs = (a: number, b: number) => Math.abs(toNorm(pd, a) - toNorm(pd, b)) > SAME;
  const was = lineAt(line, pd, from[0]), goesOn = lineAt(line, pd, to[0]);
  const into: LanePoint[] = from[0] > 0 && differs(was, from[1]) ? [[from[0], was]] : [];
  const out: LanePoint[] = !(stays || stepped(pd)) && differs(goesOn, to[1]) ? [[to[0], goesOn]] : [];
  return [...line.filter(p => p[0] < from[0]), ...into, ...thinLine(moved, pd), ...out, ...line.filter(p => p[0] > to[0])];
}

/**
 * The song with a movement recorded on a knob of a track, or on the master volume. own: the value it had before, which it keeps up to the
 * movement if it had no line.
 */
export function recordLine(s: Song, trackId: string, place: KnobPlace, pd: ParamDef, own: number, moved: Line): Song {
  if (!moved.length) return s;
  const line = lineAtPlace(s, trackId, place);
  // A knob without a line stays where the hand leaves it, as there is nothing for it to go back to
  return putLine(s, trackId, place, withMovement(line ?? [[moved[0][0], own]], moved, pd, !line));
}
