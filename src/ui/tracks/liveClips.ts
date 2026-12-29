// What is being recorded, as clips of its track that grow while it goes on: the sound of the microphone, and notes, those held down too. They are
// only shown: the song gets notes as they are complete, and a take once it ends.
import type { Engine } from '../../audio/Engine';
import { barAt } from '../../core/bars';
import { isAudioClip } from '../../core/audioClips';
import { BINS_PER_SECOND } from '../../core/livePeaks';
import { recordNote } from '../../core/recording';
import type { Clip, Song, Track } from '../../core/song';
import { beatsIn, secondsBetween } from '../../core/songTime';
import { takePeaks } from './takePeaks';

/** The ids of clips that are not in the song yet, and of the take's sound. */
const NEW = 'live-notes', TAKE = 'live-take';
/** The least that is drawn, in beats. */
const LEAST = 1 / 16;

/** The clips of a track as shown while it is recorded. red: those recorded into now. */
export interface LiveTrack { track: Track; red: ReadonlySet<string> }

/** What the recording knows: the clips it has made since the song was last moved, and the one that was asked for. apart: it leaves the other clips alone, as it becomes a new take. */
export interface TakeSoFar { clips: readonly string[]; into?: string; apart?: boolean }

/** Works out the clips of the recording that goes on. */
export class LiveClips {
  /** Where the recording has gone on from without a jump, and how far it was last. */
  private run?: { take: number; from: number; to: number };

  constructor(private readonly engine: Engine, readonly trackId: string, private readonly soFar: () => TakeSoFar) {}

  /** The track with what is recorded on it now, or undefined while nothing is, as in the count-in. */
  of(song: Song, track: Track): LiveTrack | undefined {
    const now = this.engine.recorder.placeNow();
    if (track.id !== this.trackId || now === undefined) return undefined;
    const { takes: take } = this.engine.recorder, { run } = this;
    // A step back is a loop gone round, and a long one ahead the song moved
    const goesOn = run?.take === take && now >= run.to - 1e-3 && now < run.to + 4;
    this.run = goesOn ? { ...run, to: now } : { take, from: now, to: now };
    return track.mic ? this.sound(song, this.notes(song, track, now, false), now) : this.notes(song, track, now, true);
  }

  /** The track with the notes held now written in, and a clip for the notes to come if none is there. */
  private notes(song: Song, track: Track, now: number, alone: boolean): LiveTrack {
    const so = this.soFar();
    if (!so.apart) return this.writtenIn(song, track, now, alone, so);
    // Worked out as if there were no other clips, which then lie under it
    const others = track.clips.filter(c => !so.clips.includes(c.id)), only = { ...track, clips: track.clips.filter(c => so.clips.includes(c.id)) };
    const live = this.writtenIn({ ...song, tracks: song.tracks.map(t => (t.id === track.id ? only : t)) }, only, now, alone, so);
    return { ...live, track: { ...live.track, clips: [...others, ...live.track.clips] } };
  }

  private writtenIn(song: Song, track: Track, now: number, alone: boolean, { clips: own, into }: TakeSoFar): LiveTrack {
    const mine = [...own, NEW];
    let s = song;
    for (const n of this.engine.recorder.sounding()) s = recordNote(s, track.id, n, mine, NEW, into);
    const shown = s.tracks.find(t => t.id === track.id) ?? track, covers = (c: Clip) => !isAudioClip(c) && c.start <= now && now < c.start + c.length;
    const last = shown.clips.filter(c => mine.includes(c.id) && c.start <= now).sort((a, b) => b.start - a.start)[0];
    let { clips } = shown;
    // A new clip grows with the song, not a bar at a time, up to the clip after it
    if (last) {
      const next = Math.min(Infinity, ...clips.filter(c => c.start > last.start).map(c => c.start)), ends = Math.max(now - last.start, LEAST, ...last.notes.map(n => n.start + n.length));
      clips = clips.map(c => (c === last ? { ...c, length: Math.min(ends, next - c.start) } : c));
    } else if (alone && !clips.some(covers)) {
      const from = Math.min(this.run!.from, now), before = Math.max(0, ...clips.filter(c => c.start < now).map(c => c.start + c.length)), start = Math.max(barAt(song, from).start, Math.min(before, now));
      clips = [...clips, { id: NEW, kind: 'notes', start, length: Math.max(LEAST, now - start), notes: [] }];
    }
    const red = clips.filter(c => mine.includes(c.id) ? c.id === (last?.id ?? NEW) : alone && covers(c)).map(c => c.id);
    return { track: { ...shown, clips }, red: new Set(red) };
  }

  /** The same with the sound of the microphone on top: of a take over a loop, the round that goes on. */
  private sound(song: Song, live: LiveTrack, now: number): LiveTrack {
    const take = this.engine.takes.now();
    if (!take) return live;
    const { loop, peaks } = take, whole = peaks.bins / BINS_PER_SECOND;
    let { beat } = take, secs = whole;
    if (loop) {
      const first = secondsBetween(song, beat, loop.to), each = secondsBetween(song, loop.from, loop.to);
      if (secs > first && each > 0) { secs = (secs - first) % each; beat = loop.from; }
    }
    if (secs <= 0 || beat > now) return live;
    takePeaks.show(TAKE, { values: peaks.from(Math.round((whole - secs) * BINS_PER_SECOND)), bins: Math.round(secs * BINS_PER_SECOND), secs, channels: 1 });
    const clip: Clip = { id: TAKE, kind: 'audio', start: beat, length: Math.max(LEAST, beatsIn(song, beat, secs)), notes: [], audio: { sample: TAKE, at: 0, secs } };
    return { track: { ...live.track, clips: [...live.track.clips, clip] }, red: new Set([...live.red, TAKE]) };
  }
}

/** Whether a clip is only shown, and cannot be pressed: it is not in the song yet. */
export const isLive = (clipId: string) => clipId === NEW || clipId === TAKE;
