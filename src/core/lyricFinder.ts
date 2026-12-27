// Places for the lines of the lyrics, from a recording of somebody singing them: its phrases, which are what lies between its longest pauses, as
// many as there are lines. The words are not listened to, so this is right only where the singer pauses after each line. Pure rules.
import { isAudioClip } from './audioClips';
import { isSung, LONG_REST, placeLine, placeRest, tidyBeat, type LyricLine } from './lyrics';
import { soundingIn, soundsIn, type LevelCourse } from './silence';
import { MIN_LENGTH, type Song, type Track } from './song';
import { secondsBetween } from './songTime';
import { unswung } from './swing';

/** The shortest pause that is looked at, in seconds: shorter ones lie within words. */
const SHORTEST = 0.2;
/** How much longer the pauses between the lines must be than those within them for the places to be trusted. */
const CLEAR = 1.3;

/** What was found. sounds: how many pieces of singing there are; places: where each line begins, in beats, if there are at least as many as lines; sure: whether the pauses between the lines stand out. */
export interface FoundLines { sounds: number; lines?: LyricLine[]; sure: boolean }

/** The lyrics placed on the phrases of a track's recordings. course: the level of a sample along the way, if it is known; under: what counts as silence, in decibels under the loudest. */
export function linesFound(s: Song, t: Track, course: (sample: string) => LevelCourse | undefined, under: number): FoundLines {
  const pieces = t.clips.filter(isAudioClip).flatMap(c => {
    const levels = course(c.audio.sample);
    return levels ? soundingIn(c, s, soundsIn(levels, { under, least: SHORTEST }), { before: 0, after: 0 }) : [];
  }).sort((a, b) => a.from - b.from);
  // Recordings of one track may touch or overlap, and then it goes on
  const sung: { from: number; to: number }[] = [];
  for (const p of pieces) {
    const last = sung[sung.length - 1];
    if (last && p.from <= last.to + MIN_LENGTH) last.to = Math.max(last.to, p.to); else sung.push({ ...p });
  }
  const old = (s.lyrics ?? []).map(({ text }): LyricLine => ({ text })), wanted = old.filter(isSung).length;
  if (!wanted || sung.length < wanted) return { sounds: sung.length, sure: false };
  const pauses = sung.slice(1).map((p, i) => ({ at: i + 1, secs: secondsBetween(s, sung[i].to, p.from) })).sort((a, b) => b.secs - a.secs);
  const between = pauses.slice(0, wanted - 1), within = pauses[wanted - 1], begins = [0, ...between.map(p => p.at)].sort((a, b) => a - b);
  let lines = old, index = 0;
  const heard = (beat: number) => tidyBeat(unswung(beat, s.swing));
  begins.forEach((begin, i) => {
    while (index < lines.length && !isSung(lines[index])) index++;
    // A long pause is a rest, so that the words do not stay lit through it
    if (i && secondsBetween(s, sung[begin - 1].to, sung[begin].from) > LONG_REST) ({ lines, at: index } = placeRest(lines, index, heard(sung[begin - 1].to)));
    lines = placeLine(lines, index++, heard(sung[begin].from)).lines;
  });
  return { sounds: sung.length, lines, sure: !within || (between[between.length - 1]?.secs ?? Infinity) >= within.secs * CLEAR };
}
