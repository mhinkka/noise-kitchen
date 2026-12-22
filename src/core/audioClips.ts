// Audio clips: a recording, of a voice or a guitar, or a loop dropped in, placed on a track's timeline. The sound itself is a sample kept in
// the browser (audio/samples.ts); the clip only names it and says where it lies. A recording keeps its own speed whatever the tempo, so its
// place is the beat where its first sound plays, and how far into it a beat lies is worked out in seconds (secondsBetween).
// Pure rules only: audio/clipPlayer.ts plays them, ui/tracks draws them.
import { dbOf } from './levels';
import { uid } from './patch';
import type { Clip, Song } from './song';
import { beatsIn, secondsBetween, type Tempo } from './songTime';

/** The recording an audio clip plays. */
export interface AudioTake {
  /** The sample's id in the browser's store (smp-…). */
  sample: string;
  /** Where the recording starts, in beats from the start of the clip (or of each round of a repeating clip): below 0 once its start is cut off. */
  at: number;
  /** How long the recording is, in seconds, for drawing it before it is loaded. */
  secs: number;
  /** How loud it plays, as a gain; 1 when missing. */
  gain?: number;
}

/** The ids samples are stored under, and so those an audio clip can name. */
export const SAMPLE_ID = /^smp-[\w-]+$/;
/** The loudest an audio clip plays, as a gain. */
export const MAX_CLIP_GAIN = 4;
/** The longest a recording can be, in seconds: what 25 MB of 16-bit mono at 48 kHz holds, and more than enough for a loop. */
export const MAX_TAKE_SECS = 30 * 60;

/** Whether a clip plays a recording rather than notes. */
export const isAudioClip = (c: Clip): c is Clip & { kind: 'audio'; audio: AudioTake } => c.kind === 'audio' && !!c.audio;

/** An audio clip's recording read back from storage, or null if it is not one. */
export function sanitizeTake(x: unknown): AudioTake | null {
  const r = x as Partial<Record<keyof AudioTake, unknown>> | null;
  if (!r || typeof r !== 'object' || typeof r.sample !== 'string' || !SAMPLE_ID.test(r.sample)) return null;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
  const at = num(r.at) ?? 0, secs = num(r.secs) ?? 0, gain = num(r.gain);
  if (secs <= 0) return null;
  return {
    sample: r.sample, at: Math.max(-1e5, Math.min(1e5, at)), secs: Math.min(MAX_TAKE_SECS, secs),
    ...(gain !== undefined && gain !== 1 ? { gain: Math.max(0, Math.min(MAX_CLIP_GAIN, gain)) } : {}),
  };
}

/**
 * A piece of a recording to play: from beat `start` up to beat `end` of the song, its first sound being at beat `anchor`, so that it plays
 * from `offset` seconds into the recording.
 */
export interface AudioPiece { clip: string; sample: string; start: number; end: number; anchor: number; offset: number; gain: number }

/**
 * The pieces of recordings that start from beat `from` up to but not including `to`: where a round of a clip, or the recording in it, begins.
 * jump: the song arrives at `from` by starting, looping or being moved, so what is already under way there starts in the middle.
 */
export function audioStarting(clips: readonly Clip[], from: number, to: number, tempo: Tempo, jump: boolean): AudioPiece[] {
  const out: AudioPiece[] = [];
  for (const c of clips) {
    if (!isAudioClip(c)) continue;
    const clipEnd = c.start + c.length, size = c.loop ?? c.length;
    if (c.start >= to || clipEnd <= from) continue;
    const first = c.loop ? Math.max(0, Math.floor((from - c.start) / size)) : 0;
    const last = c.loop ? Math.floor((Math.min(to, clipEnd) - c.start - 1e-9) / size) : 0;
    for (let k = first; k <= last; k++) {
      const round = c.start + k * size, roundEnd = Math.min(round + size, clipEnd), anchor = round + c.audio.at;
      const begin = Math.max(round, anchor);
      const start = begin >= from && begin < to ? begin : jump && from > begin && from < roundEnd ? from : undefined;
      if (start === undefined || start >= roundEnd) continue;
      const offset = secondsBetween(tempo, anchor, start);
      if (offset >= c.audio.secs) continue;
      out.push({ clip: c.id, sample: c.audio.sample, start, end: roundEnd, anchor, offset, gain: c.audio.gain ?? 1 });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

/** The ids of every sample the song's audio clips play, each once. */
export const songTakes = (s: Song): string[] => [...new Set(s.tracks.flatMap(t => t.clips.filter(isAudioClip).map(c => c.audio.sample)))];

/** How many beats a recording lasts when its first sound plays at beat `from`, at the song's tempo. */
export const takeBeats = (t: Tempo, from: number, secs: number) => beatsIn(t, from, secs);

/** A new audio clip that plays a whole recording from beat `start`, its first sound on that beat. */
export function audioClip(t: Tempo, start: number, take: Pick<AudioTake, 'sample' | 'secs'>): Clip {
  const length = Math.max(1 / 16, takeBeats(t, start, take.secs));
  return { id: uid('clip'), kind: 'audio', start, length: Math.round(length * 1e6) / 1e6, notes: [], audio: { sample: take.sample, at: 0, secs: take.secs } };
}

/** Whether a track holds any audio clip. */
export const hasAudio = (clips: readonly Clip[]) => clips.some(isAudioClip);

/** How much one step of Louder or Quieter changes a recording, in decibels. */
export const GAIN_STEP_DB = 3;

/** An audio clip played louder or quieter by some decibels, within 0 to MAX_CLIP_GAIN; any other clip as it is. */
export function withGain(c: Clip, db: number): Clip {
  if (!isAudioClip(c)) return c;
  const gain = Math.min(MAX_CLIP_GAIN, (c.audio.gain ?? 1) * 10 ** (db / 20));
  const { gain: _old, ...audio } = c.audio;
  return { ...c, audio: Math.abs(gain - 1) < 1e-3 ? audio : { ...audio, gain: Math.round(gain * 1e4) / 1e4 } };
}

/** How loud a recording plays, in decibels: 0 as it was recorded. */
export const gainDb = (t: AudioTake) => dbOf(Math.max(1e-4, t.gain ?? 1));

/**
 * An audio clip made as long as its recording again, after its edges were trimmed: from the recording's first sound, or the song's start, to its end.
 * A repeating clip keeps its place and length, and each round becomes the whole recording.
 */
export function wholeTake(c: Clip, t: Tempo): Clip {
  if (!isAudioClip(c)) return c;
  if (c.loop) return { ...c, loop: Math.max(1 / 16, takeBeats(t, c.start, c.audio.secs)), audio: { ...c.audio, at: 0 } };
  const anchor = c.start + c.audio.at, start = Math.max(0, anchor), end = anchor + takeBeats(t, anchor, c.audio.secs);
  return { ...c, start, length: Math.max(1 / 16, end - start), audio: { ...c.audio, at: anchor - start } };
}
