// Putting a performance into the song: what was launched from the grid (core/launch.ts) becomes ordinary clips on the timeline, after the last bar or in
// place of the bars it was played in, and sounds the same there. Tracks that stayed on their timeline are there as they were. Pure rules. See decision 118.
import { lineAt } from './automation';
import { barAt, nearestBar } from './bars';
import { clipWithin } from './clipCut';
import { unlinked } from './clipLinks';
import { launchedClip, roundLength, type LaunchChange, type Performance } from './launch';
import { sceneColor, sceneName, scenesOf, takesSlots } from './launchGrid';
import { isMixPlace, mixValue } from './mixLines';
import type { LanePoint } from './lanes';
import { uid } from './patch';
import { rearranged } from './rearrange';
import { colorSection, freeName, placedSections, startSection } from './sections';
import { lastBarEnd, sectionsEnd, updateTrack, type Clip, type Song, type Track } from './song';
import { defOf } from './subpatch';
import { levels, SubPath } from './subPath';
import { linesOfTrack, putLine, type TrackLine } from './trackLines';

/** Slack for comparing beats. */
const HAIR = 1e-6;
const tidy = (beat: number) => Math.round(beat * 1e6) / 1e6;

/** Where a performance goes: after the last bar of the song, or over the bars it was played in. */
export type PutWhere = 'after' | 'inPlace';

/** The bars a performance takes up: from its first beat to the bar line nearest to its last, one bar at least. */
export function performedBars(s: Song, p: Performance): { from: number; to: number } {
  const first = barAt(s, p.from + HAIR);
  return { from: first.start, to: Math.max(first.end, nearestBar(s, p.to)) };
}

/** A stretch in which a track played something launched, or nothing. */
interface Played { from: number; to: number; now: NonNullable<LaunchChange['now']> }

/** The stretches in which a track had left its timeline. */
const playedBy = (changes: readonly LaunchChange[], to: number): Played[] => changes.flatMap(({ from, now }, i) => {
  const end = Math.min(to, changes[i + 1]?.from ?? to);
  return now && end - from > HAIR ? [{ from, to: end, now }] : [];
});

/** The value a knob has by itself, without its line. */
function ownValue(s: Song, t: Track, l: TrackLine): number {
  if (isMixPlace(l)) return mixValue(s, t.id, l) ?? l.pd.def;
  const ids = l.module.split('/'), id = ids.pop()!, path = SubPath.of(ids).prefix;
  const m = levels(t.instrument).find(x => x.path.prefix === path)?.patch.modules.find(x => x.id === id);
  return m?.params[l.param] ?? (m && defOf(m).params.find(p => p.id === l.param)?.def) ?? l.pd.def;
}

/** A line that rests at a value from one beat up to another, as the knobs of a launched track do. */
function rested(l: TrackLine, from: number, to: number, value: number): LanePoint[] {
  const before = l.points.filter(p => p[0] < from - HAIR), after = l.points.filter(p => p[0] > to + HAIR);
  const at = (beat: number) => lineAt(l.points, l.pd, beat);
  return [...before, [from, at(from - HAIR)], [from, value], [to, value], [to, at(to)], ...after];
}

/** The song with a performance as clips on its timeline. The clips are those of the grid as they are now. */
export function performed(s: Song, p: Performance, where: PutWhere): Song {
  const { from, to } = performedBars(s, p), end = Math.max(lastBarEnd(s) ?? 0, sectionsEnd(s)), at = where === 'after' ? end : from, by = at - from;
  // The stretch it was played in goes there first, with the tracks that stayed on their timeline, the chords and the tempo
  let out = where === 'after' ? rearranged(s, [{ from: 0, to: end }, { from, to }]) : s;
  for (const t of s.tracks) {
    const stretches = playedBy(p.tracks[t.id] ?? [], to);
    if (!stretches.length) continue;
    for (const { from: a, to: b, now } of stretches) {
      const x = tidy(a + by), y = tidy(b + by), slot = now.scene && t.slots?.[now.scene];
      out = updateTrack(out, t.id, tr => {
        const left = tr.clips.flatMap(c => {
          const parts = [...clipWithin(c, { from: 0, to: x }, out, tr), ...clipWithin(c, { from: y, to: Infinity }, out, tr)];
          return parts.map((part, i) => (i ? { ...part, id: uid('clip') } : part));
        });
        const start = tidy(now.start + by), whole: Clip | undefined = slot ? { ...unlinked(launchedClip(slot, start, y - start)), id: uid('clip') } : undefined;
        // A round that nothing repeats is a plain clip
        const once = whole && whole.loop! >= whole.length - HAIR && !whole.follow ? (({ loop: _loop, ...c }) => c)(whole) : whole;
        const heard = once ? clipWithin(once, { from: x, to: y }, out, tr) : [];
        return { ...tr, clips: [...left, ...heard] };
      });
      const track = out.tracks.find(tr => tr.id === t.id)!;
      for (const l of linesOfTrack(track)) {
        const value = ownValue(out, track, l);
        out = putLine(out, t.id, l, rested(l, x, y, value));
      }
    }
  }
  return withSceneSections(out, s, p, where, { at, to: tidy(to + by), by });
}

/** The song with scenes after its last bar, one after another, as if they were launched so. rounds: how often each goes round its longest clip. */
export function arrangeScenes(s: Song, list: readonly { id: string; rounds: number }[]): Song {
  const tracks: Record<string, LaunchChange[]> = {}, scenes: { id: string; at: number }[] = [];
  let at = 0;
  for (const { id, rounds } of list) {
    scenes.push({ id, at });
    for (const t of s.tracks.filter(takesSlots)) (tracks[t.id] ??= []).push({ track: t.id, from: at, now: { at, start: at, ...(t.slots?.[id] ? { scene: id } : {}) } });
    at += rounds * roundLength(s, id);
  }
  return performed(s, { from: 0, to: at, tracks, scenes }, 'after');
}

/** The scenes of a performance as sections of the song, each from where it began. What the last one cuts in two goes on after it under its own name. */
function withSceneSections(song: Song, s: Song, p: Performance, where: PutWhere, { at, to, by }: { at: number; to: number; by: number }): Song {
  const starts = p.scenes.filter(x => scenesOf(s).some(y => y.id === x.id) && x.at + by < to - HAIR);
  if (!starts.length) return song;
  const cut = placedSections(song).find(x => x.start < to - HAIR && x.end > to + HAIR);
  let out = song;
  const start = (beat: number, name: string, color?: string) => {
    out = startSection(out, beat, freeName(out, name));
    const made = placedSections(out).find(x => Math.abs(x.start - barAt(out, beat).start) < HAIR);
    if (made) out = colorSection(out, made.index, color);
  };
  // What was there before, and what was played before the first scene, are not an Intro
  if (where === 'after' && at > 0 && !placedSections(out).length) start(0, 'Song');
  if (where === 'after' && starts[0].at + by > at + HAIR) start(at, 'Launched');
  for (const x of starts) start(x.at + by, sceneName(s, x.id), scenesOf(s).find(y => y.id === x.id)!.color ?? sceneColor(s, scenesOf(s).find(y => y.id === x.id)!));
  if (cut && where === 'inPlace') start(to, cut.name, cut.color);
  return out;
}
