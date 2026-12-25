// Turning a clip or a whole track into a recording of itself, which other programs call bouncing, and joining or slicing recordings, which needs the same: which song is rendered for it, where the
// sound is cut into clips, and the song with those in it. Pure rules: audio/bouncer.ts renders and keeps the sound, ui/tracks/bounceDialog.tsx
// shows how far it is. See decision 125.
import type { AudioTake } from './audioClips';
import { MAX_CLIP_GAIN } from './audioClips';
import { barAt, barNumberAt, barsBetween } from './bars';
import { EDGE } from './clipFades';
import { placedSlot, putSlot, sceneName, slotPlace } from './launchGrid';
import { FROZEN_TAIL, MOST_FROZEN, playedAlone, whyNotRecorded } from './freeze';
import { joinsOf, whyNotJoin } from './joinClips';
import { withSlices, type Slices } from './slices';
import { slotSong } from './slotSong';
import { addedTrack, lastBarEnd, mixTrack, pasteTrack, renameTrack, trackName, updateTrack, type Clip, type Song, type Track } from './song';
import { beatsBack, beatsIn, secondsBetween, tempoAt } from './songTime';
import { placedClips } from './timeline';
import { uid } from './patch';

/** What is turned into recordings: clips of notes, on the timeline or in the grid to launch, each by itself; all of a track; recordings to become one on their track; or the pieces of some for the keys of a MULTI. */
export type BounceWhat = { clips: readonly string[] } | { track: string } | { join: readonly string[] } | { slice: Slices };

/** Why something cannot be turned into a recording, for the user. */
export class BounceRefused extends Error {}

/** What is rendered: a song with nothing but the sound wanted, from beat `start` to `to`, and `tail` seconds of what rings on. */
export interface BouncePart {
  song: Song;
  start: number; to: number; tail: number;
  /** The beat from which the sound is wanted: after `start` for a clip that goes round, whose first round is left out. */
  from: number;
  /** key: a clip for a key of a MULTI, whose gain is that of its zone; clip: one clip with all it plays; round: one that goes round without a seam; track: a clip for each stretch that sounds. */
  into: 'clip' | 'round' | 'track' | 'key';
}

/** One thing to render. clip: the clip whose place the recording takes; name: what the recording is called, given one of the clips made. */
export interface BounceJob { part: BouncePart; clip?: string; name(made: Clip): string }

/** Refuses what cannot be rendered ahead, or is too long to. */
function check(t: Track, s: Song, from: number, to: number) {
  const why = whyNotRecorded(t);
  if (why) throw new BounceRefused(why);
  if (secondsBetween(s, from, to) > MOST_FROZEN) throw new BounceRefused(`This is longer than ${MOST_FROZEN / 60} minutes, which is too long for a recording.`);
}

/** The clip as it is rendered. In the grid it is heard as it goes round, so that what rings on from the end of one round is there at the start of the next. */
function clipJob(s: Song, id: string): BounceJob | undefined {
  const at = placedClips(s, [id])[0], slot = at ? undefined : slotPlace(s, id), clip = at?.clip ?? slot?.clip, t = s.tracks.find(x => x.id === (at ?? slot)?.trackId);
  if (!clip || !t || clip.kind !== 'notes') return undefined;
  const to = clip.start + clip.length;
  if (slot) {
    check(t, s, 0, clip.length);
    const song = playedAlone(slotSong(s, id)!, t, [{ ...clip, start: 0 }, placedSlot(clip, clip.length)]);
    return { clip: id, name: () => `${trackName(t)}, ${sceneName(s, slot.sceneId)}`, part: { song, start: 0, from: clip.length, to: 2 * clip.length, tail: 0, into: 'round' } };
  }
  check(t, s, clip.start, to);
  return { clip: id, name: c => `${trackName(t)}, bar ${barNumberAt(s, barAt(s, c.start).start)}`, part: { song: playedAlone(s, t, [clip]), start: clip.start, from: clip.start, to, tail: FROZEN_TAIL, into: 'clip' } };
}

/** Recordings played by themselves, without what the instrument of their track may sound. */
const recordingsAlone = (s: Song, t: Track, clips: readonly Clip[], to: number): BouncePart =>
  ({ song: playedAlone(s, { ...t, instrument: { modules: [], cables: [] } }, [...clips]), start: clips[0].start, from: clips[0].start, to, tail: 0, into: 'clip' });

/** The recordings that become one on each track. */
function joinJobs(s: Song, ids: readonly string[]): BounceJob[] {
  const joins = joinsOf(s, ids);
  if (!joins.length) throw new BounceRefused('Select two or more recordings of a track to join them.');
  return joins.map(({ track, clips }) => {
    const to = Math.max(...clips.map(c => c.start + c.length)), why = whyNotJoin({ track, clips });
    if (why) throw new BounceRefused(why);
    if (secondsBetween(s, clips[0].start, to) > MOST_FROZEN) throw new BounceRefused(`Together they are longer than ${MOST_FROZEN / 60} minutes, which is too long for a recording.`);
    return { clip: clips[0].id, name: c => `${trackName(track)}, bar ${barNumberAt(s, barAt(s, c.start).start)}, joined`, part: recordingsAlone(s, track, clips, to) };
  });
}

/** The pieces for the keys of a MULTI, each by itself. */
function sliceJobs(s: Song, { track, pieces }: Slices): BounceJob[] {
  const t = s.tracks.find(x => x.id === track);
  if (!t) throw new BounceRefused('The track is not in the song any more.');
  return pieces.map((p, i) => ({ clip: p.id, name: () => `${trackName(t)}, slice ${i + 1}`, part: { ...recordingsAlone(s, t, [p], p.start + p.length), into: 'key' as const } }));
}

/** What is to be rendered, in turn. Throws a BounceRefused that says why, if it cannot be. */
export function bounceJobs(s: Song, what: BounceWhat): BounceJob[] {
  if ('clips' in what) {
    const jobs = what.clips.flatMap(id => clipJob(s, id) ?? []);
    if (!jobs.length) throw new BounceRefused('Only clips of notes can be turned into recordings.');
    return jobs;
  }
  if ('join' in what) return joinJobs(s, what.join);
  if ('slice' in what) return sliceJobs(s, what.slice);
  const t = s.tracks.find(x => x.id === what.track), to = lastBarEnd(s);
  if (!t) throw new BounceRefused('The track is not in the song any more.');
  if (!to) throw new BounceRefused('The song has no clips yet, so there is no telling how long the recording should be.');
  check(t, s, 0, to);
  return [{ name: c => `${trackName(t)}, bar ${barNumberAt(s, barAt(s, c.start).start)}`, part: { song: playedAlone(s, t, t.clips.filter(c => c.kind === 'notes')), start: 0, from: 0, to, tail: FROZEN_TAIL, into: 'track' } }];
}

// ---------------------------------------------------------------------------------------------------
// Cutting the sound into clips

/** A sound rendered: one array for each channel. */
export interface BounceSound { channels: readonly Float32Array[]; rate: number }

/** A clip for a part of the sound, whose sample is yet to be named, and that sound as it is stored. */
export interface BounceCut { clip: Clip & { audio: AudioTake }; channels: Int16Array[]; rate: number }

/** Below this a sound is taken for silence: −80 dB. */
const SILENT = 1e-4;
/** Sound is looked through in blocks of this many samples. */
const BLOCK = 512;
/** What rings on for no longer than this after the notes, in seconds, is not worth a clip longer than theirs. */
const HARDLY = 0.05;
/** The most bytes of sound in one recording, a little under what a sample may have (MAX_BYTES in audio/samples.ts). */
export const MOST_BYTES = 24 * 1024 * 1024;

const loudIn = (channels: readonly Float32Array[], from: number, to: number) =>
  channels.some(c => { for (let i = Math.max(0, from); i < Math.min(to, c.length); i++) if (Math.abs(c[i]) > SILENT) return true; return false; });

/** Where the last sound ends, in samples; 0 for silence. */
function lastSound(channels: readonly Float32Array[]): number {
  for (let end = channels[0]?.length ?? 0; end > 0; end -= BLOCK) if (loudIn(channels, end - BLOCK, end)) return end;
  return 0;
}

/** How loud a second of sound is, as the square of its level; 0 past its end. */
function power(channels: readonly Float32Array[], from: number, rate: number): number {
  let sum = 0;
  for (const c of channels) for (let i = Math.max(0, from); i < Math.min(from + rate, c.length); i++) sum += c[i] ** 2;
  return sum;
}

/** Over how long a sound that has not died away after the longest tail is faded out, in seconds. */
const FADE = 0.5;

/** A stretch of the song that becomes one clip. on: the next goes on with the same sound where this one ends; after: it goes on with that of the one before. */
interface Stretch { from: number; to: number; on?: boolean; after?: boolean }

/** A stretch in parts that fit into a recording each, cut at bar lines. */
function parted(p: BouncePart, { from, to }: Stretch, most: number): Stretch[] {
  const out: Stretch[] = [];
  let at = from;
  while (secondsBetween(p.song, at, to) > most) {
    const limit = at + beatsIn(p.song, at, most), line = barAt(p.song, limit).start, cut = line > at + 1e-6 ? line : limit;
    out.push({ from: at, to: cut, on: true, ...(out.length ? { after: true } : {}) });
    at = cut;
  }
  return [...out, { from: at, to, ...(out.length ? { after: true } : {}) }];
}

/** The clips a sound becomes, in order; none if it is silent. most: bytes in one recording. */
export function bounceCuts(p: BouncePart, { channels: given, rate }: BounceSound, most = MOST_BYTES): BounceCut[] {
  const { song } = p, [a, b] = given, same = !!b && a.every((v, i) => v === b[i]), channels = same ? [a] : given, length = a?.length ?? 0;
  const frame = (beat: number) => Math.min(length, Math.round(secondsBetween(song, p.start, beat) * rate));
  const last = lastSound(channels);
  if (!last || !loudIn(channels, frame(p.from), length)) return [];
  // What is still about as loud after the longest tail never stops by itself, as a drone: it ends with the notes. A long reverb fades out there
  const cutOff = last > length - BLOCK, drone = cutOff && power(channels, length - rate, rate) > power(channels, frame(p.to), rate) / 4;
  const end = p.into === 'round' || drone || last < frame(p.to) + HARDLY * rate ? p.to : Math.max(p.to, p.start + beatsIn(song, p.start, last / rate));
  const whole: Stretch[] = [];
  if (p.into === 'track') {
    for (const bar of barsBetween(song, p.from, end)) {
      if (!loudIn(channels, frame(bar.start), frame(bar.end))) continue;
      const before = whole[whole.length - 1];
      if (before && Math.abs(before.to - bar.start) < 1e-6) before.to = bar.end; else whole.push({ from: bar.start, to: bar.end });
    }
    // Its fade is at the end of the sound, not at that of the bar
    if (cutOff && !drone && whole.length) whole[whole.length - 1].to = end;
  } else whole.push({ from: p.from, to: end });
  // One louder than a file can hold is stored softer, and played louder by its clip
  let peak = 1;
  for (const c of channels) for (const v of c) peak = Math.max(peak, Math.abs(v));
  // MULTI plays a sample of one channel 3 dB softer on each side, as its panning keeps the power
  const gain = Math.min(MAX_CLIP_GAIN, Math.round(peak * (p.into === 'key' && channels.length === 1 ? Math.SQRT2 : 1) * 1e4) / 1e4);
  return whole.flatMap(w => parted(p, w, most / 2 / channels.length / rate - 1)).map(({ from, to, on, after }) => {
    // A sound that is already there where the clip begins starts a moment early, so that it comes in without a click (gainPoints in clipFades.ts). Over that
    // same moment the clip before it goes, which makes the two as loud as the whole
    const edge = Math.ceil(EDGE * rate), first = frame(from), early = first >= edge && (after || loudIn(channels, first - edge, first)) ? edge : 0;
    const till = Math.min(length, frame(to) + (on ? 2 * edge : 0)), tempo = tempoAt(song, from), secs = (till - first + early) / rate;
    const fades = cutOff && !drone && till >= length - BLOCK && p.into !== 'round';
    const steady = !song.tempos?.some(x => x.beat > from && x.beat < to);
    return {
      rate, channels: channels.map(c => Int16Array.from(c.subarray(first - early, till), v => Math.round(Math.max(-1, Math.min(1, v / peak)) * 32767))),
      clip: {
        id: uid('clip'), kind: 'audio' as const, start: p.into === 'round' ? 0 : from, length: to - from + (on ? beatsIn(song, to, EDGE) : 0), notes: [],
        // It follows the tempo from now on, as the notes did, unless the tempo changes within it
        audio: { sample: '', at: early ? -beatsBack(song, from, early / rate) : 0, secs, ...(gain > 1 ? { gain } : {}), ...(steady ? { bpm: tempo } : {}), ...(fades ? { fadeOut: FADE } : {}) },
      },
    };
  });
}

// ---------------------------------------------------------------------------------------------------
// The song with the recordings

/** The recordings made: the clips for each clip they replace, by its id, the first of those joined, or all those of a track, under the track's. */
export type Bounced = ReadonlyMap<string, readonly Clip[]>;

/** The ends of the names of tracks that hold a recording of another. */
const RECORDED = ' (recording)';

/**
 * The song with recordings in the place of clips; or with a new track of recordings below a track, in its place in the mix, while that one is
 * switched off, so that nothing of it is lost. Recordings the track had already are copied to the new one.
 */
export function withBounced(s: Song, what: BounceWhat, made: Bounced): Song {
  if ('clips' in what) {
    return what.clips.reduce((x, id) => {
      const clips = made.get(id), at = placedClips(x, [id])[0], slot = at ? undefined : slotPlace(x, id);
      if (!clips?.length) return x;
      if (slot) return putSlot(x, slot.trackId, slot.sceneId, clips[0]);
      return at ? updateTrack(x, at.trackId, t => ({ ...t, clips: t.clips.flatMap(c => (c.id === id ? clips : [c])) })) : x;
    }, s);
  }
  if ('slice' in what) return withSlices(s, what.slice, made);
  if ('join' in what) {
    // The first clip made goes on under the id of the first piece, as the first part of a split does
    return joinsOf(s, what.join).reduce((x, { track, clips: [first, ...rest] }) => {
      const clips = made.get(first.id);
      return clips?.length ? updateTrack(x, track.id, t => ({ ...t, clips: t.clips.flatMap(c => (c.id === first.id ? [{ ...clips[0], id: first.id }, ...clips.slice(1)] : rest.some(r => r.id === c.id) ? [] : [c])) })) : x;
    }, s);
  }
  const t = s.tracks.find(x => x.id === what.track), clips = made.get(what.track);
  if (!t || !clips?.length) return s;
  const { slots: _slots, frozen: _frozen, mic: _mic, off: _off, ...mix } = t;
  const pasted = pasteTrack(s, { ...mix, instrument: { modules: [], cables: [] }, clips: [...clips, ...t.clips.filter(c => c.kind === 'audio')] }, t.id);
  const track = addedTrack(s, pasted)!, named = renameTrack(pasted, track.id, trackName(t) + RECORDED);
  const off = mixTrack(named, t.id, { off: true, solo: false });
  // What ducked under the track listens to its recording instead
  return { ...off, tracks: off.tracks.map(x => (x.duck?.by === t.id ? { ...x, duck: { ...x.duck, by: track.id } } : x)) };
}

/** What was done, for the undo history. */
export function bounceLabel(s: Song, what: BounceWhat): string {
  if ('track' in what) { const t = s.tracks.find(x => x.id === what.track); return `Made a recording of “${t ? trackName(t) : 'a track'}”`; }
  if ('join' in what) return 'Joined recordings';
  if ('slice' in what) return 'Sliced a recording to keys';
  return what.clips.length === 1 ? 'Turned a clip into a recording' : `Turned ${what.clips.length} clips into recordings`;
}
