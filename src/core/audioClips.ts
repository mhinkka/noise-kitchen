// Audio clips: a recording, of a voice or a guitar, or a loop dropped in, placed on a track's timeline. The sound itself is a sample kept in
// the browser (audio/samples.ts); the clip only names it and says where it lies. A recording keeps its own speed whatever the tempo, so its
// place is the beat where its first sound plays, and how far into it a beat lies is worked out in seconds. One fitted to the tempo is measured by
// the tempo it was played at instead (paceOf in core/audioTime.ts).
// Pure rules only: audio/clipPlayer.ts plays them, ui/tracks draws them.
import { fittedAt, fittedFor, MAX_TAKE_BPM, MIN_TAKE_BPM, paceOf, sanitizePaces, type Fitted, type PartPace } from './audioTime';
import { tidySemis } from './audioTurn';
import type { Harmony } from './chordFollow';
import { fadesOf, type PieceShape } from './clipFades';
import { dbOf, MAX_CLIP_GAIN } from './levels';
import { uid } from './patch';
import { allClips, slotClips } from './slots';
import type { Clip, Song } from './song';
import { beatsIn, secondsBetween, type Tempo } from './songTime';
import { playedLine, sameLine, sanitizeLine, type TakeLine } from './takeLines';
import { clipSamples, sanitizeSpares, takesIn, type Spares } from './takeChoices';
import { heardTake, sameFollow, sanitizeTakeFollow, type TakeFollow } from './takeFollow';
import { firstSound, sanitizeRounds, type Rounds } from './takeRounds';

/** The recording an audio clip plays. */
export interface AudioTake {
  /** The sample's id in the browser's store (smp-…). */
  sample: string;
  /** Where the recording starts, in beats from the start of the clip (or of each round of a repeating clip): below 0 once its start is cut off.
   * With rounds, it is where the round that plays starts. Ask firstSound for the beat of the first sound. */
  at: number;
  /** How long the recording is, in seconds, for drawing it before it is loaded. */
  secs: number;
  /** How loud it plays, as a gain; 1 when missing. */
  gain?: number;
  /** How loud it plays along the way, beside `gain`: points in seconds of the sample. See core/takeLines.ts. */
  levels?: TakeLine;
  /** How much higher it sounds along the way, in semitones, beside `semis`: likewise. */
  bends?: TakeLine;
  /** For one that follows the song's chords: its notes and the chords they were sung over. Ask heardTake for how it sounds at a place. See core/takeFollow.ts. */
  follow?: TakeFollow;
  /** How long it fades in at the start of the clip, and out at its end, in seconds; missing for not at all. See core/clipFades.ts. */
  fadeIn?: number;
  fadeOut?: number;
  /** The rounds of a recording made over a loop, one of which plays. See core/takeRounds.ts. */
  rounds?: Rounds;
  /** Other recordings at the same place, which could play instead. See core/takeChoices.ts. */
  spares?: Spares;
  /** The tempo it was played at, for one that follows the song's; without it, it keeps its own speed. See core/audioTime.ts. */
  bpm?: number;
  /** For one stretched between its hits: the tempo each part of it was played at, in the order they play; `bpm` is then that of the whole, as a name for it. See core/hitStretch.ts. */
  paces?: readonly PartPace[];
  /** How many semitones higher than it was recorded it sounds, or lower if below 0; it lasts as long. See core/audioTurn.ts. */
  semis?: number;
  /** Whether it plays backwards. `at` is then where its last sound lies, with which it begins. */
  back?: boolean;
}

/** The ids an audio clip can name: those samples are stored under, and those of the app's own samples. */
export const SAMPLE_ID = /^(?:smp-[\w-]+|builtin:\w+)$/;
/** The longest a recording can be, in seconds: what 25 MB of 16-bit mono at 48 kHz holds, and more than enough for a loop. */
export const MAX_TAKE_SECS = 30 * 60;

/** A clip that plays a recording. */
export type AudioClip = Clip & { kind: 'audio'; audio: AudioTake };
/** Whether a clip plays a recording rather than notes. */
export const isAudioClip = (c: Clip): c is AudioClip => c.kind === 'audio' && !!c.audio;

/** An audio clip's recording read back from storage, or null if it is not one. */
export function sanitizeTake(x: unknown): AudioTake | null {
  const r = x as Partial<Record<keyof AudioTake, unknown>> | null;
  if (!r || typeof r !== 'object' || typeof r.sample !== 'string' || !SAMPLE_ID.test(r.sample)) return null;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
  const at = num(r.at) ?? 0, secs = num(r.secs) ?? 0, gain = num(r.gain), fadeIn = num(r.fadeIn) ?? 0, fadeOut = num(r.fadeOut) ?? 0;
  if (secs <= 0) return null;
  // Those have none of their own
  const rounds = sanitizeRounds(r.rounds), bpm = num(r.bpm), paces = sanitizePaces(r.paces), semis = tidySemis(num(r.semis) ?? 0), levels = sanitizeLine(r.levels, secs), bends = sanitizeLine(r.bends, secs, 'bends'), follow = sanitizeTakeFollow(r.follow), spares = sanitizeSpares(r.spares, o => sanitizeTake({ ...(o as object), spares: undefined }));
  return {
    sample: r.sample, at: Math.max(-1e5, Math.min(1e5, at)), secs: Math.min(MAX_TAKE_SECS, secs),
    ...(gain !== undefined && gain !== 1 ? { gain: Math.max(0, Math.min(MAX_CLIP_GAIN, gain)) } : {}),
    ...(levels ? { levels } : {}), ...(bends ? { bends } : {}), ...(follow ? { follow } : {}),
    ...(fadeIn > 0 ? { fadeIn: Math.min(MAX_TAKE_SECS, fadeIn) } : {}), ...(fadeOut > 0 ? { fadeOut: Math.min(MAX_TAKE_SECS, fadeOut) } : {}), ...(rounds ? { rounds } : {}),
    ...(bpm && bpm >= MIN_TAKE_BPM && bpm <= MAX_TAKE_BPM ? { bpm, ...(paces ? { paces } : {}) } : {}), ...(semis ? { semis } : {}), ...(r.back === true ? { back: true } : {}), ...(spares ? { spares } : {}),
  };
}

/**
 * A piece of a recording to play: from beat `start` up to beat `end` of the song, its first sound being at beat `anchor`, so that it plays
 * from `offset` seconds into the recording. fitted: how its sound is made, if it is not played as it is; the offset is then into the sound made.
 */
export interface AudioPiece extends PieceShape { clip: string; sample: string; start: number; end: number; anchor: number; offset: number; fitted?: Fitted }

/** How exactly two clips must meet to play as one: in beats of the song, and in seconds of the recording. */
const MEET_BEATS = 1e-5, MEET_SECS = 1e-4;
/** The same for takes, whose places have been counted from one another, in beats. */
const MEET_TAKES = 1e-4;

/** How far into its recording a clip is at its start or its end, in seconds; undefined where the recording has not begun. */
function placeAt(c: AudioClip, edge: 'start' | 'end', t: Tempo): number | undefined {
  const round = edge === 'end' && c.loop ? c.start + (Math.ceil(c.length / c.loop - 1e-9) - 1) * c.loop : c.start;
  const anchor = firstSound(t, round, c.audio), beat = edge === 'end' ? c.start + c.length : c.start;
  return anchor > beat ? undefined : secondsBetween(paceOf(t, c.audio, anchor), anchor, beat);
}

/** Whether what a clip plays is, at the same place, among the takes of another: the two are parts of one performance. */
const hasTake = (a: AudioClip, b: AudioClip) =>
  !!a.audio.spares && takesIn(a.audio).some(t => t.sample === b.audio.sample && Math.abs(a.start + a.audio.at + t.off - b.start - b.audio.at) < MEET_TAKES);

/**
 * Whether a clip goes on with the sound of another right where that ends, as the parts of a split recording do, and neither fades there.
 * Parts that play different rounds go on too, at the same place of the loop: the player went on there, though in another round. So do parts
 * that play different takes of those laid over each other.
 */
export function goesOn(a: AudioClip, b: AudioClip, t: Tempo): boolean {
  if (a === b || Math.abs(a.start + a.length - b.start) > MEET_BEATS || a.audio.fadeOut || b.audio.fadeIn) return false;
  if (a.audio.sample !== b.audio.sample) return hasTake(a, b) || hasTake(b, a);
  // One stretched between its hits has one where it meets the other, which lies in its place in both
  if ((!(a.audio.paces || b.audio.paces) && a.audio.bpm !== b.audio.bpm) || a.audio.semis !== b.audio.semis || a.audio.back !== b.audio.back || !sameLine(a.audio.bends, b.audio.bends)) return false;
  if (!sameFollow(a.audio.follow, b.audio.follow)) return false;
  const was = placeAt(a, 'end', t), now = placeAt(b, 'start', t);
  if (was === undefined || now === undefined || now >= b.audio.secs) return false;
  const each = (a.audio.rounds ?? b.audio.rounds)?.each, off = was - now;
  return Math.abs(each ? off - Math.round(off / each) * each : off) < MEET_SECS;
}

/**
 * The pieces of recordings that start from beat `from` up to but not including `to`: where a round of a clip, or the recording in it, begins.
 * harmony: the song's chords and keys, which recordings may follow. jump: the song arrives at `from` by starting, looping or being moved, so what is already under way there starts in the middle.
 */
export function audioStarting(clips: readonly Clip[], from: number, to: number, tempo: Tempo, jump: boolean, harmony?: Harmony): AudioPiece[] {
  const out: AudioPiece[] = [];
  for (const c of clips) {
    if (!isAudioClip(c)) continue;
    const clipEnd = c.start + c.length, size = c.loop ?? c.length;
    if (c.start >= to || clipEnd <= from) continue;
    const first = c.loop ? Math.max(0, Math.floor((from - c.start) / size)) : 0;
    const last = c.loop ? Math.floor((Math.min(to, clipEnd) - c.start - 1e-9) / size) : 0;
    for (let k = first; k <= last; k++) {
      const round = c.start + k * size, roundEnd = Math.min(round + size, clipEnd), anchor = firstSound(tempo, round, c.audio);
      const begin = Math.max(round, anchor);
      const start = begin >= from && begin < to ? begin : jump && from > begin && from < roundEnd ? from : undefined;
      if (start === undefined || start >= roundEnd) continue;
      if (secondsBetween(paceOf(tempo, c.audio, anchor), anchor, start) >= c.audio.secs) continue;
      const fitted = fittedFor(c, tempo, anchor, heardTake(c.audio, tempo, anchor, harmony)), offset = secondsBetween(tempo, anchor, start) - (fitted?.late ?? 0);
      const others = clips.filter(isAudioClip);
      out.push({
        clip: c.id, sample: c.audio.sample, start, end: roundEnd, anchor, offset, ...(fitted ? { fitted } : {}), gain: c.audio.gain ?? 1, ...(c.audio.levels ? { levels: playedLine(c.audio.levels, c.audio.secs, !!c.audio.back, fitted) } : {}), fades: fadesOf(c, tempo),
        into: secondsBetween(tempo, c.start, start), left: secondsBetween(tempo, roundEnd, clipEnd),
        // After a jump the clip before it does not play, so there is nothing to go on from
        joinIn: start === c.start && !(jump && start === from) && others.some(a => goesOn(a, c, tempo)),
        joinOut: roundEnd === clipEnd && others.some(b => goesOn(c, b, tempo)),
      });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

/** The ids of every sample the song's audio clips play, or could play as another take, each once. */
export const songTakes = (s: Song): string[] => [...new Set(s.tracks.flatMap(t => allClips(t).flatMap(clipSamples)))];

/** Whether a recording does not simply play as it was recorded. */
const isMade = (a: AudioTake) => !!(a.bpm || a.semis || a.back || a.bends || a.follow);

/** How the song's recordings are stretched to its tempo, transposed and turned round, each way once: what must be ready before they play. */
export function songFitted(s: Song): Fitted[] {
  const all = new Map<string, Fitted>();
  const add = (f: Fitted | undefined) => { if (f) all.set(f.key, f); };
  // Those to launch may be started at any tempo of the song
  for (const c of s.tracks.flatMap(slotClips)) if (isAudioClip(c) && isMade(c.audio)) for (const beat of [0, ...(s.tempos ?? []).map(t => t.beat)]) add(fittedAt(s, firstSound(s, beat, c.audio), c.audio));
  for (const c of s.tracks.flatMap(t => t.clips)) {
    if (!isAudioClip(c) || !isMade(c.audio)) continue;
    // Where the tempo never changes, all rounds are stretched alike, but each may have other chords to follow
    const rounds = c.loop && (s.tempos?.length || c.audio.follow) ? Math.ceil(c.length / c.loop - 1e-9) : 1;
    for (let k = 0; k < rounds; k++) {
      const first = firstSound(s, c.start + k * (c.loop ?? 0), c.audio);
      add(fittedFor(c, s, first, heardTake(c.audio, s, first, s)));
    }
  }
  return [...all.values()];
}

/** How many beats a recording lasts when its first sound plays at beat `from`, at the song's tempo, or the recording's pace. */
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
  return isAudioClip(c) ? withGainDb(c, dbOf(c.audio.gain ?? 1) + db) : c;
}

/** The quietest and the loudest a recording can be set to, in decibels. */
export const MIN_GAIN_DB = -60, MAX_GAIN_DB = Math.round(dbOf(MAX_CLIP_GAIN));

/** An audio clip that plays this loud, in decibels: 0 as it was recorded. Any other clip as it is. */
export function withGainDb(c: Clip, db: number): Clip {
  if (!isAudioClip(c)) return c;
  const gain = Math.min(MAX_CLIP_GAIN, 10 ** (db / 20));
  const { gain: _old, ...audio } = c.audio;
  return { ...c, audio: Math.abs(gain - 1) < 1e-3 ? audio : { ...audio, gain: Math.round(gain * 1e4) / 1e4 } };
}

/** How loud a recording plays, in decibels: 0 as it was recorded. */
export const gainDb = (t: AudioTake) => dbOf(Math.max(1e-4, t.gain ?? 1));

/**
 * An audio clip made as long as its recording again, after its edges were trimmed: from the recording's first sound, or the song's start, to its end.
 * A repeating clip keeps its place and length, and each round becomes the whole recording. One with rounds shows the whole round that plays.
 */
export function wholeTake(c: Clip, t: Tempo): Clip {
  if (!isAudioClip(c)) return c;
  const secs = c.audio.rounds?.each ?? c.audio.secs, anchor = c.start + c.audio.at;
  if (c.loop) return { ...c, loop: Math.max(1 / 16, takeBeats(paceOf(t, c.audio, c.start), c.start, secs)), audio: { ...c.audio, at: 0 } };
  const start = Math.max(0, anchor), end = anchor + takeBeats(paceOf(t, c.audio, anchor), anchor, secs);
  return { ...c, start, length: Math.max(1 / 16, end - start), audio: { ...c.audio, at: anchor - start } };
}
