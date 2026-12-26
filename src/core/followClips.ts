// Switching on and off that clips follow the chords of the song. How notes move is in core/chordFollow.ts, and for recordings in core/takeFollow.ts.
import type { Melody } from './analysis/melody';
import { isAudioClip, type AudioClip } from './audioClips';
import { chordsUnder, FOLLOW_WAYS, heardPitches, settled, writtenOver, type FollowWay, type Harmony } from './chordFollow';
import { alikeLinks, sameContents, withLinked } from './clipLinks';
import { mergedClip } from './clipOverlap';
import { settledLine } from './clipPainting';
import { uid } from './patch';
import { putClip, type Clip, type Song, type Track } from './song';
import { harmonyOf, playsDrums } from './songPlayback';
import { heardTake, sungOver } from './takeFollow';
import { alikeLines } from './takeLines';
import { firstSound } from './takeRounds';
import { placedClips } from './timeline';

/** How a clip follows the chords, whether it plays notes or a recording; undefined if it does not. */
export const followWay = (c: Clip): FollowWay | undefined => (c.follow ?? c.audio?.follow)?.way;

/** Whether a clip can begin to follow: it plays notes with pitches, or a recording, over at least one chord. Whether notes can be followed in the recording shows once it is listened to. */
export const canFollow = (s: Song, t: Track, c: Clip) =>
  !!s.chords && chordsUnder(c, s.chords).some(x => x.kind !== 'none') && (isAudioClip(c) || !playsDrums(t.instrument));

/** Whether a clip is heard in any of its rounds, or any later one, with other pitches than some. */
function heardOtherwise(c: Clip, h: Harmony | undefined, pitches: readonly number[] | undefined, from = 0): boolean {
  if (!pitches || !h) return false;
  for (let at = from; at < c.length; at += c.loop ?? c.length) if (heardPitches(c, c.start + at, h)?.some((p, i) => p !== pitches[i])) return true;
  return false;
}

/** Whether the chords move any note of a clip now, in any of its rounds. harmony: what it follows, from harmonyOf. */
export const isMoved = (c: Clip, harmony: Harmony | undefined) => !!c.follow && heardOtherwise(c, harmony, c.notes.map(n => n.pitch));

/** Whether a repeating clip is heard differently in one of its later rounds than in the first. */
const roundsDiffer = (c: Clip, h: Harmony | undefined) => !!c.loop && heardOtherwise(c, h, heardPitches(c, c.start, h), c.loop);

/** A clip that no longer follows, with its notes as they are heard: all its rounds written out, if they are not all alike. */
function writtenDown(s: Song, t: Track, c: Clip): Clip {
  const h = harmonyOf(s, t), { follow: _gone, ...clip } = roundsDiffer(c, h) ? mergedClip([c], h) : settled(c, h);
  return c.link ? { ...clip, link: c.link } : clip;
}

/**
 * The song with some clips of notes following no more, each as it is heard where it is. Clips linked to them that are heard the same stop with them and
 * stay linked; one over other chords, which these notes would be wrong for, is parted from them.
 */
function stopped(s: Song, ids: readonly string[]): Song {
  const all = placedClips(s, withLinked(s, ids)).flatMap(({ trackId, clip }) => (clip.follow ? [{ trackId, clip: writtenDown(s, s.tracks.find(t => t.id === trackId)!, clip) }] : []));
  const chosen = all.filter(p => ids.includes(p.clip.id)), link = alikeLinks();
  return all.filter(p => chosen.includes(p) || chosen.some(x => x.clip.link === p.clip.link && sameContents(x.clip, p.clip)))
    .reduce((x, p) => putClip(x, p.trackId, link(p.clip)), s);
}

/** What two bends may differ by and still sound the same, in semitones; and the most rounds of a recording that are written out as clips of their own. */
const UNHEARD = 0.02, MOST_ROUNDS = 500;

/**
 * A recording that no longer follows, as it is heard: what the chords bent is painted along it. One that goes round and is heard otherwise in a later
 * round becomes a clip for each, unless `one` asks for one clip, which then goes round as the first round is heard.
 */
export function takeWrittenDown(s: Song, c: AudioClip, one = false): AudioClip[] {
  const { loop, ...once } = c, { follow: _follow, ...take } = c.audio, size = loop ?? c.length, rounds = Math.max(1, Math.ceil(c.length / size - 1e-9));
  const round = (k: number) => c.start + k * size, bendsIn = (k: number) => heardTake(c.audio, s, firstSound(s, round(k), c.audio), s).bends;
  const written = (clip: AudioClip, k: number): AudioClip => { const bends = bendsIn(k); return settledLine(bends ? { ...clip, audio: { ...clip.audio, bends } } : clip, 'bends'); };
  const whole = written({ ...c, audio: take }, 0);
  if (one || rounds > MOST_ROUNDS || Array.from({ length: rounds }, (_, k) => bendsIn(k)).every(b => alikeLines(b, bendsIn(0), 'bends', UNHEARD))) return [whole];
  const { fadeIn, fadeOut, ...inside } = take;
  return Array.from({ length: rounds }, (_, k) => {
    const start = tidy(round(k)), fades = { ...(fadeIn && !k ? { fadeIn } : {}), ...(fadeOut && k === rounds - 1 ? { fadeOut } : {}) };
    return written({ ...once, id: k ? uid('clip') : c.id, start, length: tidy(Math.min(size, c.start + c.length - start)), audio: { ...inside, ...fades } }, k);
  });
}
const tidy = (beat: number) => Math.round(beat * 1e6) / 1e6;

/**
 * The song with some clips following the chords in a way, or null for not. Beginning to follow changes nothing heard in the first round of
 * a clip, and neither does stopping. Another way moves the notes from the same chords as before, so that both can be compared. melody: that of a
 * sample, if one could be followed; a recording without one goes on as it is.
 */
export function followClips(s: Song, ids: readonly string[], way: FollowWay | null, melody?: (sample: string) => Melody | null | undefined): Song {
  return placedClips(s, ids).reduce((out, { trackId, clip }) => { // clips of notes that stop are done already
    const t = s.tracks.find(x => x.id === trackId)!, was = followWay(clip);
    if (way === (was ?? null)) return out;
    if (isAudioClip(clip)) {
      const { follow } = clip.audio;
      if (!way) return takeWrittenDown(s, clip).reduce((x, c) => putClip(x, trackId, c), out);
      const heard = follow || !canFollow(s, t, clip) ? undefined : melody?.(clip.audio.sample);
      const now = follow ? { ...follow, way } : heard ? sungOver(clip.audio, clip.start, heard, way, s) : undefined;
      return now ? putClip(out, trackId, { ...clip, audio: { ...clip.audio, follow: now } }) : out;
    }
    if (!way) return out;
    if (clip.follow) return putClip(out, trackId, { ...clip, follow: { ...clip.follow, way } });
    return canFollow(s, t, clip) ? putClip(out, trackId, { ...clip, follow: writtenOver(clip, way, s) }) : out;
  }, way ? s : stopped(s, ids));
}

/** What a clip that follows does, in words for the user. */
export const followText = (way: FollowWay) => `follows the chords (${FOLLOW_WAYS[way]})`;
