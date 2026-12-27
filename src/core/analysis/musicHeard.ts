// What is heard in a recording of music, all together: the ways its beat can be counted, the likeliest first, and for each the bars, the key and the chords
// read on that beat. The slow part, boiling the sound down to a course, is a job for a worker; the rest takes a moment. See decision 159.
import { wrap } from '../params';
import { beatsOf, halfway, type BeatFound, type Pulse } from './beats';
import { beatNotes, chordWay, harmonyOf, type BeatNotes, type Harmony } from './chordsHeard';
import { musicCourse, type MusicCourse } from './course';
import { chordsSounding } from './rhythmHeard';
import { oneChannel } from './spectrogram';

/** One way of counting the music, with the harmony read on it. */
export interface WayHeard { beat: BeatFound; harmony: Harmony }
/** What was heard. ways: none where nothing repeats; sure: whether the first way stands well before the others. */
export interface MusicHeard { course: MusicCourse; ways: WayHeard[]; sure: boolean }

/** Boiling a sound down, as a job for a worker, and what comes of it. */
export interface CourseJob { music: true; channels: readonly Float32Array[]; rate: number }
export interface CourseFound { music: MusicCourse }
/** Does that job. */
export const courseFound = ({ channels, rate }: CourseJob, progress?: (done: number) => void): CourseFound => ({ music: musicCourse(oneChannel(channels), rate, progress) });

/** How much the bass and the rhythm count for where bars begin, beside how cleanly the chords change there. */
const RHYTHM = 0.05;
/** How much a backbeat counts for it: where a band plays, the snare tells the beats two and four, also where the chords change before the bar. */
const BACKBEAT = 0.05;
/** How much better bars of three beats must fit, as they are far less usual. */
const THREES = 0.02;
/** The fewest beats that tell of anything. */
const FEWEST = 4;

/** The harmony on a beat, by the best way through its chords, without chords where only drums play. */
function read(course: MusicCourse, beat: BeatFound, notes: BeatNotes, way: readonly number[]): WayHeard {
  const harmony = harmonyOf(notes, way, beat.at);
  return { beat, harmony: { ...harmony, chords: chordsSounding(course, beat, harmony.chords) } };
}

/** The bars that fit a beat best, with the harmony read on them. */
function barred(course: MusicCourse, { bars, at, ...pulse }: Pulse): WayHeard {
  const places = [at, halfway(at)], notes = places.map(p => beatNotes(course, p));
  const all = bars.map(b => { const w = chordWay(notes[+b.late], b); return { ...b, way: w.way, score: w.fits + RHYTHM * b.by + BACKBEAT * b.back - (b.perBar === 3 ? THREES : 0) }; });
  const best = all.reduce((a, b) => (b.score > a.score ? b : a)), i = +best.late;
  return read(course, { ...pulse, at: places[i], perBar: best.perBar, first: best.first }, notes[i], best.way);
}

/** Reads the music out of its course. */
export function heardIn(course: MusicCourse): MusicHeard {
  const { found, sure } = beatsOf(course);
  return { course, sure, ways: found.filter(p => p.at.length >= FEWEST && p.bars.length).map(p => barred(course, p)) };
}

/** The same beat with bars that begin some half beats later (earlier if below 0) or are of another length, with the harmony read anew on it. */
export function countedAs(course: MusicCourse, { beat }: WayHeard, { halves = 0, perBar = beat.perBar }: { halves?: number; perBar?: number }): WayHeard {
  const odd = wrap(halves, 2) === 1, at = odd ? halfway(beat.at) : beat.at, first = wrap(beat.first + Math.floor(halves / 2), perBar);
  const next: BeatFound = { ...beat, at, perBar, first }, notes = beatNotes(course, at);
  return read(course, next, notes, chordWay(notes, next).way);
}
