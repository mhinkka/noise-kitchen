// Taking the silence out of recordings: how loud a sample is along the way, which of it sounds, and cutting clips down to that. What is left stays
// where it was in the song, and the recording is whole behind it, so that an edge can be pulled out again. Pure rules. See decision 148.
import { isAudioClip, type AudioClip } from './audioClips';
import { paceOf } from './audioTime';
import { clipWithin } from './clipCut';
import { uid } from './patch';
import { MIN_LENGTH, type Clip, type Song, type Track } from './song';
import { beatsBack, beatsIn, secondsBetween, type Tempo } from './songTime';
import { firstSound } from './takeRounds';

/** The steps in which the level of a sample is kept, in seconds, and how many values make a decibel. */
const STEP = 0.005, PER_DB = 2;
/** How far below full scale the level is in each step, in half decibels: one byte each, 255 for silence. */
export type LevelCourse = Uint8Array;

/** The course of a sound: the highest value of any channel in each step. */
export function levelCourse(channels: readonly Float32Array[], rate: number): LevelCourse {
  const length = channels[0]?.length ?? 0, hop = STEP * rate, tops = new Float32Array(Math.ceil(length / hop));
  // Counted from the start each time, as a step need not be a whole number of samples
  for (const c of channels) for (let i = 0; i < c.length; i++) { const v = Math.abs(c[i]), h = Math.floor(i / hop); if (v > tops[h]) tops[h] = v; }
  return Uint8Array.from(tops, v => (v > 0 ? Math.min(255, Math.max(0, Math.round(-20 * Math.log10(v) * PER_DB))) : 255));
}

/** What happens to a sound once its key is let go: how far below its loudest it was then, in decibels, and how long it took from there to fall by `fall` more and stay there; undefined if it never did. at: when the key was let go, in seconds. */
export function letGo(course: LevelCourse, at: number, fall: number): { down: number; fell?: number } {
  // The loudest of a moment before, as a low tone goes up and down: no longer than that, as a short sound falls fast
  const key = Math.min(course.length, Math.round(at / STEP)), then = topOf(course.subarray(Math.max(0, key - 0.025 / STEP), Math.max(1, key)));
  const quiet = (v: number) => v === 255 || v >= then + fall * PER_DB, stays = Math.round(0.04 / STEP);
  let run = 0;
  for (let i = key; i < course.length; i++) {
    run = quiet(course[i]) ? run + 1 : 0;
    if (run === stays) return { down: (then - topOf(course)) / PER_DB, fell: Math.max(0, i - stays + 1 - key) * STEP };
  }
  return { down: (then - topOf(course)) / PER_DB };
}

/** What counts as silence: below how many decibels under the loudest moment of the recording, and for how many seconds at least. */
export interface Quiet { under: number; least: number }
/** The limits of both. What is left keeps a little of the silence at both ends, so shorter ones have nothing to take out. */
export const MIN_UNDER = 10, MAX_UNDER = 80, MIN_QUIET = 0.2, MAX_QUIET = 30;
/** How long a silence is at least, unless asked: longer than between words, shorter than between phrases. */
export const USUAL_QUIET = 0.5;

/** What is kept of the silence before a sound, so that it starts whole, and after it, where it dies away, in seconds. */
const BEFORE = 0.05, AFTER = 0.15;
/** Where a guess lies: so many decibels over the noise between the sounds, and within these. */
const OVER_NOISE = 10, GUESSES = [30, 50] as const;

/** The loudest step. A loop, as there may be too many to spread into a call. */
const topOf = (course: LevelCourse) => course.reduce((a, b) => Math.min(a, b), 255);

/** How far under the loudest moment the silence of a recording seems to begin, judged by the noise in its quietest tenth. */
export function guessUnder(courses: readonly LevelCourse[]): number {
  const all = courses.filter(c => topOf(c) < 255).map(c => (c.slice().sort()[Math.floor((c.length - 1) * 0.9)] - topOf(c)) / PER_DB - OVER_NOISE);
  return Math.round(Math.min(GUESSES[1], Math.max(GUESSES[0], ...(all.length ? [Math.min(...all)] : []))));
}

/** The stretches of a sample that sound, in seconds, between silences. */
export function soundsIn(course: LevelCourse, { under, least }: Quiet): { from: number; to: number }[] {
  const top = topOf(course), out: { from: number; to: number }[] = [];
  if (top === 255) return out;
  course.forEach((v, i) => {
    if (v > top + under * PER_DB || v === 255) return;
    const from = i * STEP, last = out[out.length - 1];
    if (last && from - last.to < Math.max(MIN_QUIET, least) - 1e-9) last.to = from + STEP; else out.push({ from, to: from + STEP });
  });
  return out;
}

/** Where a clip sounds, in beats of the song, in order: each with a little silence at its ends (around, in seconds), and at least as long as a clip can be. */
export function soundingIn(c: AudioClip, t: Tempo, sounds: readonly { from: number; to: number }[], around = { before: BEFORE, after: AFTER }): { from: number; to: number }[] {
  const size = c.loop ?? c.length, end = c.start + c.length, out: { from: number; to: number }[] = [], { back, secs } = c.audio;
  const times = sounds.map(({ from, to }) => ({ sound: [from, to], kept: [from - around.before, to + around.after] })).map(x => (back ? { sound: x.sound.map(at => secs - at).reverse(), kept: x.kept.map(at => secs - at).reverse() } : x))
    .sort((a, b) => a.sound[0] - b.sound[0]);
  for (let round = c.start; round < end - 1e-6; round += size) {
    const first = firstSound(t, round, c.audio), pace = paceOf(t, c.audio, first), stop = Math.min(end, round + size);
    const beat = (at: number) => (at < 0 ? first - beatsBack(pace, first, -at) : first + beatsIn(pace, first, at)), begun = out.length;
    for (const { sound, kept } of times) {
      if (Math.min(stop, beat(sound[1])) - Math.max(round, beat(sound[0])) < 1e-6) continue;
      let from = Math.max(round, beat(kept[0])), to = Math.min(stop, beat(kept[1]));
      if (to - from < MIN_LENGTH) { to = Math.min(stop, from + MIN_LENGTH); from = Math.max(round, to - MIN_LENGTH); }
      const last = out.length > begun ? out[out.length - 1] : undefined;
      if (last && from - last.to < 1e-6) last.to = Math.max(last.to, to); else out.push({ from, to });
    }
  }
  return out;
}

/** What taking the silence out did. */
export interface Unsilenced {
  song: Song;
  /** The clips that are left of those named: the first part of each has its id. */
  parts: string[];
  /** How many silences are gone, and how long they are together, in seconds of the song. */
  gone: number; secs: number;
  /** Whether nothing of the recordings sounds at all, in which case they stay as they are. */
  silent: boolean;
  /** How many recordings are not known by their sound. */
  unknown: number;
}

/** The song without the silence in some recordings on its timeline. A clip with nothing but silence goes, unless all are so. course: the level of a sample, if it is known. */
export function withoutSilence(s: Song, ids: readonly string[], course: (sample: string) => LevelCourse | undefined, quiet: Quiet): Unsilenced {
  const sounds = new Map<string, { from: number; to: number }[]>(), parts: string[] = [];
  let gone = 0, secs = 0, unknown = 0, heard = 0;
  const soundsOf = (sample: string) => {
    const known = course(sample);
    if (known && !sounds.has(sample)) sounds.set(sample, soundsIn(known, quiet));
    return sounds.get(sample);
  };
  const cut = (c: Clip, t: Track): Clip[] => {
    if (!ids.includes(c.id) || !isAudioClip(c)) return [c];
    const all = soundsOf(c.audio.sample);
    if (!all) { unknown++; parts.push(c.id); return [c]; }
    const left = soundingIn(c, s, all), end = c.start + c.length;
    heard += left.length;
    const gaps = [c.start, ...left.map(x => x.to)].map((from, i) => ({ from, to: left[i]?.from ?? end })).filter(g => g.to - g.from > 1e-6);
    if (!gaps.length) { parts.push(c.id); return [c]; }
    gone += gaps.length;
    secs += gaps.reduce((n, g) => n + secondsBetween(s, g.from, g.to), 0);
    const pieces = left.flatMap(span => clipWithin(c, span, s, t)).map((x, i) => (i ? { ...x, id: uid('clip') } : x));
    parts.push(...pieces.map(x => x.id));
    return pieces;
  };
  const song = { ...s, tracks: s.tracks.map(t => (t.clips.some(c => ids.includes(c.id)) ? { ...t, clips: t.clips.flatMap(c => cut(c, t)) } : t)) };
  const silent = !heard && !unknown && gone > 0;
  return gone && !silent ? { song, parts, gone, secs, silent, unknown } : { song: s, parts: [...ids], gone: 0, secs: 0, silent, unknown };
}
