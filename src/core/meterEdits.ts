// Changes of the bar length along the song: what the timeline and the assistant do to them. The notes stay where they are; only the bar lines
// move. core/bars.ts says where the bars are then, and core/tempo.ts does the same for tempos.
import { barAt, nearestBar, tidyMeters } from './bars';
import { MAX_METERS, type MeterChange, type Song } from './song';

/** The song with other changes; without any, the field is left out, as in songs that never had one. */
function withMeters({ meters: _old, ...s }: Song, meters: readonly MeterChange[]): Song {
  const left = tidyMeters(s.beatsPerBar, meters).slice(0, MAX_METERS);
  return left.length ? { ...s, meters: left } : s;
}

/** The song with bars of another length from the bar a beat is in, up to the next change. In the first bar it is the song's own length that changes. */
export function putMeter(s: Song, beat: number, beatsPerBar: number): Song {
  const { start } = barAt(s, beat);
  return start <= 0 ? withMeters({ ...s, beatsPerBar }, s.meters ?? []) : withMeters(s, [...(s.meters ?? []).filter(m => m.beat !== start), { beat: start, beatsPerBar }]);
}

/** The song without the change at a beat: the bars before it go on. */
export const removeMeter = (s: Song, beat: number): Song =>
  (s.meters?.some(m => m.beat === beat) ? withMeters(s, s.meters.filter(m => m.beat !== beat)) : s);

/** The song with a change moved to the bar line nearest to another beat, as the bars are without it; there it takes the place of one that is there. */
export function moveMeter(s: Song, from: number, to: number): Song {
  const m = s.meters?.find(x => x.beat === from);
  if (!m) return s;
  const rest = removeMeter(s, from), at = nearestBar(rest, to);
  return at <= 0 || at === from ? s : putMeter(rest, at, m.beatsPerBar);
}

/** The song with some bars of another length from the bar a beat is in, after which the bars go on as they were: for a bar of 2/4 in a song of 4/4. A change that is there already within those bars stays. */
export function putMeterFor(s: Song, beat: number, beatsPerBar: number, bars: number): Song {
  const { start, length } = barAt(s, beat), end = start + bars * beatsPerBar, next = putMeter(s, start, beatsPerBar);
  return (s.meters ?? []).some(m => m.beat > start && m.beat <= end) ? next : putMeter(next, end, length);
}
