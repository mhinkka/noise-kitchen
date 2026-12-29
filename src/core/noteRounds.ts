// Recording notes as new takes, in place of adding them to the notes that are there: every round of a loop with notes becomes a take of its own. While it is
// recorded, each round has clips of its own on the track, which at the end are laid over what was there; or, when recording into one clip from its editor, a take
// in that clip. What it writes are changes of the song, for whoever records to make (ui/useRecording.ts, core/capture.ts). See decision 225.
import { mergedClip } from './clipOverlap';
import { isAudioClip } from './audioClips';
import type { LaneKind, LanePoint } from './lanes';
import { identified, noteTakesIn, withNoteTakes } from './noteTakes';
import type { BeatRange } from './passage';
import { uid } from './patch';
import { cleared, notesOut } from './punch';
import { recordLane, recordNote } from './recording';
import { putClip, removeClips, type Clip, type Note, type Song } from './song';
import { pickTake, putTake } from './takePicking';
import { resizeClip } from './timeline';

/** A change of the song. */
export type SongChange = (s: Song) => Song;
/** Moves of a wheel to write, as recordLane takes them. */
interface Moves { kind: LaneKind; from: number; points: readonly LanePoint[] }
/** One round. id: of the take it becomes; clips: those it was written into, of which the open ones may still grow; waiting: moves of a wheel before its first note. */
interface Round { id: string; clips: string[]; open: string[]; notes: number; waiting: Moves[] }

const HAIR = 1e-6;
const clipsOn = (s: Song, trackId: string): readonly Clip[] => s.tracks.find(t => t.id === trackId)?.clips ?? [];

/** The song with the notes of a track silent, in a stretch or everywhere, for playing only: what is there is not to be heard while something else is recorded in its place. */
export function withoutNotes(s: Song, trackId: string, range?: BeatRange): Song {
  return range ? notesOut(s, trackId, range) : { ...s, tracks: s.tracks.map(t => (t.id === trackId ? { ...t, clips: t.clips.filter(isAudioClip) } : t)) };
}

/** The song after a change that sees only some clips of a track. The others stay under them. */
function among(s: Song, trackId: string, ids: readonly string[], change: SongChange): Song {
  const others = clipsOn(s, trackId).filter(c => !ids.includes(c.id)), withClips = (x: Song, fn: (c: readonly Clip[]) => readonly Clip[]): Song => ({ ...x, tracks: x.tracks.map(t => (t.id === trackId ? { ...t, clips: [...fn(t.clips)] } : t)) });
  return withClips(change(withClips(s, c => c.filter(x => ids.includes(x.id)))), c => [...others, ...c]);
}

/** A clip as long as a stretch, with what it has of it. */
const spanning = (c: Clip, { from, to }: BeatRange): Clip => resizeClip(resizeClip(c, 'start', from, 0), 'end', to, 0);

/** One recording as it goes on. */
export class NoteRounds {
  private readonly rounds = new Map<number, Round>();
  /** The take played as the recording into a clip began, of which the new ones are copies. */
  private readonly base: string;

  /** range: the stretch recorded, if not the song; into: the clip recorded into from its editor, if any. */
  constructor(readonly trackId: string, readonly range?: BeatRange, private readonly into?: Clip) { this.base = into?.takes?.id ?? uid('take'); }

  /** The clips the round that goes on is written into. */
  get open(): readonly string[] { return this.rounds.get(this.latest)?.open ?? []; }
  /** The ids of the takes made. */
  get takes(): readonly string[] { return [...this.rounds.values()].filter(r => r.notes).map(r => r.id); }
  /** Whether it is written into one clip, and not into clips of its own. */
  get inside() { return !!this.into; }

  /** The song was moved: notes go into another clip from now on. */
  moved() { for (const r of this.rounds.values()) r.open = []; }

  /** Writes a note of a round. */
  note(note: Note, round: number): SongChange {
    const r = this.of(round), before = r.waiting.splice(0).map(m => this.moves(r, round, m));
    r.notes++;
    const id = this.newClip(r), own = r.open.slice(0, -1), write = this.within(r, round, s => recordNote(s, this.trackId, note, own, id, this.into?.id));
    return s => write(before.reduce((x, fn) => fn(x), s));
  }

  /** Writes moves of a wheel, or keeps them until the round has a note: without any it becomes no take. */
  lane(moves: Moves, round: number): SongChange | undefined {
    const r = this.of(round);
    if (r.notes) return this.moves(r, round, moves);
    r.waiting.push(moves);
    return undefined;
  }

  /** What is left to do at the end, if anything. broken: the round that was broken off, which plays only if there is no other. */
  finish(broken: number): SongChange | undefined {
    const { trackId } = this, made = [...this.rounds].sort((a, b) => a[0] - b[0]).filter(([, r]) => r.notes), waiting = [...this.rounds.values()].flatMap(r => r.waiting);
    if (!made.length) {
      // Only a wheel was moved: that belongs to the notes there
      const id = uid('clip');
      return waiting.length ? s => waiting.reduce((x, m) => recordLane(x, trackId, m.kind, m.from, m.points, [id], id, this.into?.id), s) : undefined;
    }
    const plays = ([...made].reverse().find(([n]) => n !== broken) ?? made[made.length - 1])[1], last = made[made.length - 1][1];
    if (this.into) return plays === last ? undefined : s => this.choosing(s, plays.id);
    return s => {
      const loop = this.range ?? (made.length > 1 && s.loop && !s.loop.off ? { from: s.loop.start, to: s.loop.end } : undefined);
      const takes = made.map(([, r]) => {
        const own = clipsOn(s, trackId).filter(c => r.clips.includes(c.id)), inLoop = !!loop && own.length > 0 && own.every(c => c.start + c.length > loop.from + HAIR && c.start < loop.to - HAIR);
        const clips = inLoop ? [spanning(own.length > 1 ? mergedClip(own) : own[0], loop)] : own;
        return clips.map((c): Clip => ({ ...c, takes: { id: r.id, now: 0, others: [] } }));
      });
      const laid = takes.reduce((x, clips) => putTake(x, trackId, clips), removeClips(s, made.flatMap(([, r]) => r.clips)));
      if (plays === last) return laid;
      return pickTake(laid, trackId, c => { const k = isAudioClip(c) ? -1 : noteTakesIn(c).findIndex(t => t.id === plays.id); return k < 0 ? undefined : k; }, { from: 0, to: Infinity });
    };
  }

  private get latest() { return Math.max(...this.rounds.keys()); }

  private of(round: number): Round {
    let r = this.rounds.get(round);
    if (!r) this.rounds.set(round, r = { id: uid('take'), clips: [], open: [], notes: 0, waiting: [] });
    return r;
  }

  /** An id for a clip, should what is written next need another. */
  private newClip(r: Round): string {
    const id = uid('clip');
    r.clips.push(id);
    r.open = [...r.open, id];
    return id;
  }

  private moves(r: Round, round: number, { kind, from, points }: Moves): SongChange {
    const id = this.newClip(r), own = r.open.slice(0, -1);
    return this.within(r, round, s => recordLane(s, this.trackId, kind, from, points, own, id, this.into?.id));
  }

  /** A change made to what belongs to a round: its own clips, or its take of the clip recorded into. */
  private within(r: Round, round: number, change: SongChange): SongChange {
    const { into, trackId, base, range } = this, newest = round === this.latest, own = [...r.clips];
    if (!into) return s => among(s, trackId, own, change);
    return s => {
      const now = clipsOn(s, trackId).find(c => c.id === into.id);
      if (!now) return change(s);
      let c = now.takes ? now : { ...now, takes: { id: base, now: 0, others: [] } };
      const before = c.takes!.id, all = noteTakesIn(c);
      if (!all.some(t => t.id === r.id)) {
        // What was there in the stretch gives way in the new take only
        const from = all.find(t => t.id === base) ?? all[c.takes!.now], notes = range ? cleared(from.notes, { from: range.from - c.start, to: range.to - c.start }) : from.notes;
        c = withNoteTakes(c, [...all, { ...from, notes, id: r.id }], all.length);
      }
      const out = change(this.choosing(putClip(s, trackId, c), r.id));
      return newest ? out : this.choosing(out, before);
    };
  }

  /** The song with one take of the clip recorded into playing. */
  private choosing(s: Song, id: string): Song {
    const c = clipsOn(s, this.trackId).find(x => x.id === this.into?.id), all = c ? noteTakesIn(identified(c)) : [], k = all.findIndex(t => t.id === id);
    return c && k >= 0 && c.takes?.id !== id ? putClip(s, this.trackId, withNoteTakes(c, all, k)) : s;
  }
}

/** The clip a recording into its editor goes into, if there is one of notes. */
export const recordedInto = (s: Song, trackId: string, clipId: string): Clip | undefined => clipsOn(s, trackId).find(c => c.id === clipId && !isAudioClip(c));
