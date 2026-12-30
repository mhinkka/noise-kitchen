// Plays a song: keeps the playhead, and hands each track's notes to its instrument a little ahead of time
// with their exact times. The engine runs it on the module clock, before the modules.
import { barsOf, type Bars } from '../core/bars';
import { activeLoop, followsSong, lastBarEnd, trackOf, type Clip, type Song, type Track } from '../core/song';
import { audioStarting, hasAudio, type AudioPiece, type AudioTake } from '../core/audioClips';
import { laneAt, laneEvents, LANE_KINDS, LANES, type LaneKind } from '../core/lanes';
import type { Harmony } from '../core/chordFollow';
import { isOn } from '../core/groups';
import { harmonyOf, notesStarting, songNoteTargets, soundingAt, waitsForNotes, type NotesRun } from '../core/songPlayback';
import type { Passage } from '../core/passage';
import { beatAt, nextSpans, playTimeOf, secondsBetween, spanAt, tempoAt, timeOf, type Cursor, type Span, type Tempo } from '../core/songTime';
import type { Patch } from '../core/types';
import type { NoteReceiver } from './noteReceiver';
import { PlayedNotes, type Played } from './playedNotes';
import { Launcher } from './launcher';
import type { LaunchPlace } from '../core/launch';
import type { SequencerKeys } from './sequencerKeys';
import type { SongClock } from './songClock';

/** How far ahead of the audio clock the song is scheduled, in seconds: longer than a tick, as in the sequencers. */
const LOOKAHEAD = 0.12;
/** How long after pressing Play the first beat sounds, in seconds, so that it is not late. */
const LEAD = 0.05;

/** How long after a stop volume, pan and automated knobs go back to rest, in seconds, and how gently (SETTLE): what still rings after a fade must not come back. */
export const RING = 2.5;
const SETTLE = 0.3;
/** The time a lane takes where a note starts with it: too short to hear, and the pitch takes none at all. */
const AT_ONCE = 0.001;

/** What of a track's channel strip the lanes of its clips move. */
export interface TrackStrip {
  /** Moves the volume (a gain) or the pan (added to the track's own) at time t. time: how gently, in seconds. */
  move(kind: 'vol' | 'pan', value: number, t: number, time?: number): void;
}

/** What the transport needs from the engine. */
export interface TransportHost {
  /** The time on the audio clock. */
  now(): number;
  /** The running module with this engine id, if it plays notes. */
  receiver(id: string): NoteReceiver | undefined;
  /** What stands in for a module that plays notes, on a track that has only a sequencer. */
  keys?(trackId: string): SequencerKeys;
  /** The pitches held by hand on a track whose instrument plays them, the last one pressed at the end. */
  heldOn?(trackId: string): ReadonlySet<number>;
  /** A track's channel strip, for the volume and pan lanes of its clips. */
  strip?(trackId: string): TrackStrip | undefined;
  /** Whether a recording is under way, which may go on past the end of the song. */
  recording?(): boolean;
  /** Plays the recordings of audio clips. */
  audio?: {
    /** Plays a piece of a recording on a track from audio time `when` until `until`. */
    play(trackId: string, piece: AudioPiece, when: number, until: number): void;
    /** Stops every recording, or those of one track, at audio time t. */
    stopAll(t: number, trackId?: string): void;
  };
  /** Plays the recordings of frozen tracks. */
  frozen?: {
    /** The song is `offset` seconds from its first beat at audio time `when`: a track's recording plays there. */
    follow(trackId: string, offset: number, when: number): void;
    stopAll(t: number): void;
  };
}

/** How long stretches already played are remembered, in seconds, for telling where a note heard a moment ago was. */
const MEMORY = 1;

/**
 * A track as the transport plays it. targets: the engine ids of the modules that play its notes; controls: of those that are bent
 * and modulated; lanes: those its clips have.
 */
interface Part {
  id: string; clips: readonly Clip[]; targets: readonly string[]; controls: readonly string[]; lanes: readonly LaneKind[];
  /** Whether it has audio clips to play: only a track that is on. */
  audio: boolean;
  /** Whether notes say when its sequencers run, as nothing plays them: those played by hand, and those of its clips too unless Run has the say in the song (see waitsForNotes). */
  runs?: { clips: boolean; besideRun: boolean };
  /** Whether it plays as a recording of itself, in place of its instrument. */
  frozen: boolean;
  /** What its clips that follow the chords follow, if any do. */
  harmony?: Harmony;
}
/** A note that has been started and not yet ended. end: in beats. */
interface Sounding { track: string; targets: readonly string[]; pitch: number; end: number; /** When it starts. */ t: number }
/** A note handed out, by the time it starts. */
interface Struck { track: string; pitch: number; t: number }

/** How close two times are that count as the same moment, in seconds. */
const TOGETHER = 0.005;
/** Slack for comparing beats. */
const HAIR = 1e-6;

/** Part.runs of a track, by how its notes run its sequencers. */
const runsOf = (t: Track, how: NotesRun | undefined): Part['runs'] => how && { clips: waitsForNotes(t), besideRun: how === 'beside run' };

/** The song's transport: play, stop and the playhead. Tells its subscribers when any of it changes, the tempo too, but not the moving playhead. */
export class Transport implements SongClock {
  /** Where scheduling goes on from; time is −1 until it is known (see begin). */
  private cursor: Cursor = { beat: 0, time: -1, jump: true };
  private on = false;
  private begins?: number;
  /** The beat play was told to stop at, if any. */
  private until?: number;
  /** Where the song's last bar ends; undefined for a song without clips. */
  private end?: number;
  private counting = 0;
  /** Which beat is at a time, for a song that joins in with something under way (see playAlong). */
  private along?: (t: number) => number;
  private jumped?: { at: number };
  private due: readonly Span[] = [];
  private count = 0;
  private started = 0;
  /** The latest stretches scheduled, for finding the playhead. */
  private recent: Span[] = [];
  /** The tracks as they play now, and as their timelines have them. */
  private parts: readonly Part[] = [];
  private own: readonly { part: Part; soundsOn: boolean }[] = [];
  /** What is launched from the grid of clips, in place of the timeline of its tracks. */
  readonly launcher: Launcher = new Launcher(this);
  /** The notes handed out for a moment still to come. */
  private struck: Struck[] = [];
  private range: Song['loop'];
  /** The passage playing in place of the song, and where the song stood before it. */
  private part?: Passage;
  private home = 0;
  /** When the last release of every note takes effect: what starts again after it must not start before it. */
  private quiet = 0;
  private map: Tempo = { bpm: 120 };
  /** The tempo subscribers were last told of. */
  private told = 120;
  private meter: Bars = { beatsPerBar: 4 };
  private tones: Harmony = {};
  private following: ReadonlySet<string> = new Set();
  private moduleIds: readonly string[] = [];
  private sounding: Sounding[] = [];
  /** The notes handed out, with their times, for showing them. */
  private readonly played = new PlayedNotes();
  /** The lanes that are not at rest now, by track and kind, and where they were last moved to. */
  private readonly moved = new Map<string, { part: Part; kind: LaneKind; value: number }>();
  private held = new Set<string>();
  /** The audio clips as last played, to see whether a change of the song moved them. */
  private takes = '';
  private readonly listeners = new Set<() => void>();

  constructor(private readonly host: TransportHost) {}

  get playing() { return this.on; }
  /** The tempo where the playhead is. During the count-in, the one the song starts at. */
  get bpm() { return tempoAt(this.map, this.position()); }
  /** The song's tempo and its changes. */
  get tempo() { return this.map; }
  get spans() { return this.due; }
  get serial() { return this.count; }
  /** How long the bars of the song are. */
  get bars() { return this.meter; }
  get harmony() { return this.tones; }
  /** The stretch that loops now, if any: the song's, or the passage playing in its place. */
  get loop(): Song['loop'] {
    const { part } = this;
    if (this.launcher.active) return undefined;
    return part ? (part.loop ? { start: part.from, end: part.to } : undefined) : this.range;
  }
  /** The passage playing now, if it is not the song that plays. */
  get passage() { return this.part; }
  /** When the song last started, on the audio clock; undefined until that is known. */
  get startsAt() { return this.begins; }
  /** Counts how often it was started or moved to another place: what is played while it stays the same is played in one go. */
  get runs() { return this.started; }
  /** The last time the song was moved to another place while it played, and when it goes on from there: another object for each. */
  get lastJump() { return this.jumped; }
  /** How many beats were counted in before that. */
  get countIn() { return this.counting; }
  /** The beat up to which notes have been handed out, a little ahead of the playhead. */
  get scheduled() { return this.cursor.beat; }

  /** Calls cb when playing starts or stops, the playhead is moved, or the song changes. Returns a function that stops listening. */
  readonly subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => { this.listeners.delete(cb); };
  };
  private tell() { this.told = this.bpm; this.listeners.forEach(cb => cb()); }

  /** Takes over a changed song, while playing too. patch: the song as the engine plays it (see songEnginePatch); frozen: the tracks that play as recordings of themselves. */
  setSong(s: Song, patch: Patch, frozen?: { has(trackId: string): boolean }) {
    const targets = songNoteTargets(patch);
    this.own = s.tracks.map(t => ({
      soundsOn: isOn(s, t), part: {
        id: t.id, clips: t.clips, harmony: harmonyOf(s, t), targets: targets.get(t.id)?.notes ?? [], controls: targets.get(t.id)?.controls ?? [], lanes: [], audio: false, runs: runsOf(t, targets.get(t.id)?.runs), frozen: !!frozen?.has(t.id),
      },
    }));
    this.launcher.setSong(s);
    this.following = new Set(s.tracks.filter(followsSong).map(t => t.id));
    this.moduleIds = patch.modules.map(m => m.id);
    const was = this.range;
    this.range = activeLoop(s);
    this.end = lastBarEnd(s);
    this.map = { bpm: s.bpm, tempos: s.tempos, swing: s.swing };
    this.reached = { beat: 0, secs: 0 };
    this.meter = barsOf(s);
    this.tones = { chords: s.chords, key: s.key, keys: s.keys };
    const moved = this.arrange();
    if (this.on && this.cursor.time >= 0) { this.refreshLanes(); if (moved) this.restartAudio(); this.catchUpFrozen(); }
    this.keepInLoop(was);
    this.tell();
  }

  /**
   * Once a loop is made, moved or switched on elsewhere than where the playhead is, that goes to the nearest place in it. was: the loop before. At the end a song
   * that plays would go round at once, so it goes on from the start. A recording and a passage are left alone, and so is a playhead moved out of a loop later.
   */
  private keepInLoop(was: Song['loop']) {
    const { range, cursor } = this;
    if (!range || (was?.start === range.start && was.end === range.end) || this.part || this.launcher.active || this.host.recording?.()) return;
    const at = cursor.beat;
    if (this.on) { if (at < range.start || at >= range.end) this.goOnFrom(range.start); return; }
    if (at >= range.start && at <= range.end) return;
    this.started++;
    this.cursor = { ...cursor, beat: at < range.start ? range.start : range.end, jump: true };
  }

  /** Goes on from another beat while it plays, once what is handed out has played. */
  private goOnFrom(beat: number) {
    this.started++;
    this.releaseAll();
    this.cursor = { beat, time: this.cursor.time, jump: true };
    this.recent = [];
  }

  /** Has every track play its timeline, or what is launched on it. Returns whether other recordings play now. */
  private arrange(): boolean {
    this.parts = this.own.map(({ part, soundsOn }) => {
      const clips = this.launcher.clipsOf(part.id) ?? part.clips;
      return { ...part, clips, lanes: LANE_KINDS.filter(k => clips.some(c => c.lanes?.[k])), audio: soundsOn && hasAudio(clips) };
    });
    const audio = this.parts.map(p => (p.audio ? p.clips.filter(c => c.audio) : []));
    // Another tempo is another sound for those fitted to it, and other chords for those that follow them
    const some = (of: (a: AudioTake) => unknown) => audio.some(x => x.some(c => c.audio && of(c.audio)));
    const takes = JSON.stringify([audio, some(a => a.follow) ? this.tones : null, ...(some(a => a.bpm || a.follow) ? [this.map.bpm, this.map.tempos] : [])]);
    const moved = takes !== this.takes;
    this.takes = takes;
    return moved;
  }

  /** Whether a track plays clips launched from the grid, or none in their place, rather than its timeline. */
  left(trackId: string) { return this.launcher.has(trackId); }

  /**
   * The beat to stop at by itself: the one play was told, or else the end of the song's last bar. While a loop still
   * holds the playhead, while recording, and in a song without clips, it plays on until it is stopped. So it does while clips are launched.
   */
  private get ending() {
    if (this.launcher.active) return undefined;
    if (this.part?.loop && this.cursor.beat < this.part.to) return undefined;
    if (this.until !== undefined) return this.until;
    return this.host.recording?.() || (this.range && this.cursor.beat < this.range.end) ? undefined : this.end;
  }

  /** Whether the playhead is at the end of the song or past it, so that Play has nothing to go on with. */
  get atEnd() { return this.ending !== undefined && this.position() >= this.ending; }

  /** Plays on from the playhead, after a count-in of some beats. until: the beat to stop at, in place of the song's end. */
  play(countIn = 0, until?: number) {
    if (this.on) return;
    this.on = true;
    this.started++;
    this.until = until;
    this.along = this.jumped = undefined;
    this.begins = undefined;
    this.counting = countIn;
    this.held.clear();
    this.cursor = { beat: this.cursor.beat, time: -1, jump: true };
    this.recent = [];
    this.tell();
  }

  /** Plays from the beat that beatAt has for the time the song starts at, so as to join in with what is under way, such as the metronome alone. */
  playAlong(beatAt: (t: number) => number) {
    if (this.on) return;
    // Not by seek, which tells everyone of a song that stands still: a take begun just before would end
    this.cursor = { beat: Math.max(0, beatAt(this.host.now())), time: -1, jump: true };
    this.play();
    this.along = beatAt;
  }

  /**
   * Plays a passage, once or over and over, after a count-in of some beats, in place of anything that plays. The song does not loop in it,
   * and has its playhead back where it was when the passage ends or is stopped.
   */
  playPassage(p: Passage, countIn = 0) {
    this.stop();
    this.home = this.cursor.beat;
    this.cursor = { beat: p.at ?? p.from, time: -1, jump: true };
    this.part = p;
    this.play(countIn, p.to);
  }

  /** Gives the passage that plays over and over other ends. Past the new end it goes on from the new start; before that start it plays on into it. */
  movePassage({ from, to }: Passage) {
    const { part, cursor } = this;
    if (!part?.loop || (part.from === from && part.to === to)) return;
    this.part = { ...part, from, to };
    this.until = to;
    if (cursor.beat >= to) this.goOnFrom(from);
    this.tell();
  }

  /** Changes whether the passage playing plays over and over. */
  loopPassage(loop: boolean) {
    if (!this.part || !!this.part.loop === loop) return;
    this.part = { ...this.part, loop };
    this.tell();
  }

  /** The beat the playhead would stand at if all stopped now: where it is, or was before a passage or launched clips. */
  get restsAt() { return this.part ? this.home : this.launcher.active ? this.launcher.home : this.position(); }

  /** Stops, leaving the playhead where it is, and releases every note. Sequencers that follow the song stop too. ended: the song came to its end, so what frozen tracks have recorded of it rings on. */
  stop(ended = false) {
    if (!this.on) return;
    const at = this.position(), beat = this.restsAt;
    if (this.part) this.part = this.until = undefined;
    this.endLaunch(at);
    this.on = this.closing = false;
    this.releaseAll(ended);
    this.restLanes();
    this.due = [];
    this.recent = [];
    this.count++;
    this.cursor = { beat, time: -1, jump: true };
    this.held = new Set(this.moduleIds.filter(id => this.follows(id)));
    this.tell();
  }

  #seeks = 0;
  /** How many times the playhead was put somewhere, which counts also when it was there already: the views then show it. */
  get seeks() { return this.#seeks; }

  /** Moves the playhead to a beat, playing on from there if the song plays. A passage ends, as it has its own place. */
  seek(beat: number) {
    this.#seeks++;
    if (this.part) this.stop();
    this.started++;
    this.releaseAll();
    this.endLaunch(this.position());
    // What is already scheduled still plays, so the new place follows it
    if (this.on && this.cursor.time >= 0) this.jumped = { at: this.cursor.time };
    this.cursor = { beat: Math.max(0, beat), time: this.cursor.time, jump: true };
    this.recent = [];
    this.tell();
  }

  /** Every track goes back to its timeline, as the song stops or is moved. */
  private endLaunch(at: number) {
    if (!this.launcher.active) return;
    this.launcher.end(at);
    this.arrange();
  }

  /** Starts the song at a beat for clips just launched. */
  begin(beat: number, countIn = 0) {
    this.cursor = { beat, time: -1, jump: true };
    this.arrange();
    this.play(countIn);
  }

  placed(p: LaunchPlace): LaunchPlace {
    const { range, cursor: { beat } } = this;
    // The song may have gone back at the end of its loop already, a little ahead of what is heard. That end is then where the loop starts
    if (this.launcher.active || !range || !(beat < this.position()) || p.at < range.end - HAIR) return p;
    const by = range.end - range.start;
    return { at: p.at - by, start: p.start - by };
  }

  /** What was pressed for a beat that is handed out already plays from there all the same: the old notes of its tracks end, and the new ones are handed out late. */
  relaunch() {
    if (!this.on || this.cursor.time < 0) return;
    const at = this.launcher.due();
    if (at !== undefined && at < this.cursor.beat - HAIR) this.launchAt(at);
  }

  /** Changes the tracks whose clips waited for a beat. What was handed out from there on is handed out anew. */
  private launchAt(beat: number) {
    const now = this.host.now(), changes = this.launcher.advance(beat), ids = new Set(changes.map(c => c.track));
    this.arrange();
    // The stretches handed out from that beat on, in one run: not those of the round before, had the song looped since
    const late: Span[] = [];
    for (const s of [...this.recent].reverse()) {
      if (s.to <= beat + HAIR || (late.length && Math.abs(s.to - late[0].from) > HAIR)) break;
      late.unshift(s.from < beat ? { ...s, from: beat, time: timeOf(s, beat), jump: false } : s);
    }
    this.switchTracks(ids, beat, Math.max(now, late[0]?.time ?? this.cursor.time));
    // Notes handed out for a moment still to come cannot be called back. Those the new clip starts then too go on as its own; the others end as soon as they have begun
    const ahead = this.sounding.filter(x => ids.has(x.track));
    for (const [i, s] of late.entries()) this.playSpan({ ...s, jump: false }, { only: ids, fresh: i ? undefined : ids, now });
    this.endNotes(x => ahead.includes(x), x => x.t);
    this.closing = this.launcher.over;
  }

  /** What tracks played ends at audio time t, as they play something else from there on. */
  private switchTracks(ids: ReadonlySet<string>, beat: number, t: number) {
    this.endNotes(x => ids.has(x.track) && x.t < t - TOGETHER, () => t);
    for (const id of ids) this.host.audio?.stopAll(t, id);
    for (const p of this.parts) if (ids.has(p.id)) for (const kind of LANE_KINDS) {
      const value = laneAt(p.clips, kind, beat);
      if (value !== (this.moved.get(`${p.id}/${kind}`)?.value ?? LANES[kind].rest)) this.move(p, kind, value, t);
    }
  }

  position() { return this.beatOf(this.host.now()); }

  /** The beat that plays at audio time t, which may lie a little back. Before the song starts, the one it starts on. */
  beatOf(t: number) { return (this.on ? beatAt(this.recent, t) : undefined) ?? this.cursor.beat; }

  /** How many beats of the count-in are left, or 0. */
  countdown() {
    if (!this.on || !this.counting) return 0;
    return this.begins === undefined ? this.counting : Math.min(this.counting, Math.max(0, Math.ceil((this.begins - this.host.now()) * this.bpm / 60)));
  }

  /** The modules that play a track's notes, or what runs its sequencers in their place. */
  receivers(trackId: string): NoteReceiver[] {
    const part = this.parts.find(p => p.id === trackId), keys = part?.runs && this.host.keys?.(trackId);
    return [...(keys ? [keys] : []), ...(part?.targets ?? []).flatMap(id => this.host.receiver(id) ?? [])];
  }

  /** The pitches a track's clips have struck this moment, however short. */
  strikesNow(trackId: string): number[] { return this.played.struck(trackId, this.host.now()); }
  /** The pitches a track's clips sound now, from the lowest up. */
  pitchesNow(trackId: string): number[] { return this.played.at(trackId, this.host.now()); }

  /** The notes of all clips that begin after one time on the audio clock and up to another, a moment ago at most. */
  notesBegun(after: number, upTo: number): Played[] { return this.played.begun(after, upTo); }

  follows(id: string) { return this.following.has(trackOf(id) ?? ''); }
  notesAt(id: string, beat: number, run = false) {
    const part = this.partOf(id);
    if (run && part?.runs?.besideRun) return undefined;
    return this.byHand(id) || (part?.runs?.clips ? soundingAt(part.clips, beat, part.harmony).length > 0 : undefined);
  }
  noteAt(id: string, t: number) {
    const part = this.partOf(id);
    if (!part) return undefined;
    const held = part.runs ? this.host.keys?.(part.id).pitch : [...this.host.heldOn?.(part.id) ?? []].pop(), notes = held === undefined && this.on && this.follows(id) ? soundingAt(part.clips, this.beatOf(t + 1e-4), part.harmony) : []; // a hair later, so that a note that starts just then counts
    // Of a chord the lowest, as its root most often is
    const last = notes[notes.length - 1]?.start;
    return held ?? (notes.length ? Math.min(...notes.filter(n => n.start === last).map(n => n.pitch)) : undefined);
  }
  /** Whether a module leaves the notes to the sequencers of its track, as a KIT does that they play: a key held then runs them, rather than playing the module. */
  leavesNotes(id: string) {
    const part = this.partOf(id);
    return !!part?.runs && !part.targets.includes(id);
  }
  byHand(id: string) {
    const part = this.partOf(id);
    return !!part?.runs && !!this.host.keys?.(part.id).down;
  }
  private partOf(moduleId: string) { const track = trackOf(moduleId); return this.parts.find(p => p.id === track); }
  isHeld(id: string) { return this.held.has(id); }
  release(id: string) { this.held.delete(id); }

  /** Schedules what falls due. The engine calls it at every tick of the module clock, before the modules. */
  advance(now: number) {
    if (!this.on) return;
    this.played.forget(now);
    this.struck = this.struck.filter(x => x.t > now - MEMORY);
    let { cursor } = this;
    if (this.closing) {
      this.due = [];
      this.count++;
      if (now >= cursor.time) this.stop();
      return;
    }
    const { ending } = this;
    if (ending !== undefined && cursor.beat >= ending) {
      // Everything up to the end is scheduled: wait for it to have played
      this.due = [];
      this.count++;
      if (now >= cursor.time) this.stop(!this.part && ending === this.end);
      return;
    }
    if (cursor.time < 0) {
      cursor = { ...cursor, time: Math.max(now + LEAD, this.quiet) + this.counting * 60 / tempoAt(this.map, cursor.beat) };
      if (this.along) cursor.beat = Math.max(0, this.along(cursor.time));
      this.along = undefined;
      this.begins = cursor.time;
    }
    // After a hold-up, such as a tab in the background, the song goes on from where it was
    else if (cursor.time < now) cursor = { ...cursor, time: now + 0.01 };
    const next = nextSpans(cursor, now + LOOKAHEAD, this.map, this.loop);
    const at = ending === undefined ? -1 : next.spans.findIndex(s => s.from < ending && s.to >= ending);
    if (ending !== undefined && at >= 0) {
      const last = next.spans[at];
      next.spans.length = at + 1;
      last.to = ending; // exactly, so that nothing on that beat starts
      next.cursor = { beat: ending, time: timeOf(last, ending), jump: false };
    }
    this.cursor = next.cursor;
    this.due = next.spans;
    this.count++;
    this.recent = [...this.recent.slice(spanAt(this.recent, now - MEMORY)), ...next.spans];
    for (const s of next.spans) if (!this.playLaunching(s)) break;
    if (this.bpm !== this.told) this.tell();
    if (ending !== undefined && next.cursor.beat >= ending) this.endNotes(() => true, () => next.cursor.time);
  }

  /** To be called before the audio context is replaced: the song goes on from the same place on the new one. */
  contextLost() {
    const beat = this.position();
    this.sounding = []; // the modules holding them go too
    this.struck = [];
    this.played.clear();
    this.moved.clear();
    this.due = [];
    this.recent = [];
    this.quiet = 0; // the new clock starts over
    this.begins = this.along = undefined;
    this.counting = 0;
    this.cursor = { beat, time: -1, jump: true };
  }

  /** Plays a span, cut where launched clips start in it. Returns false if all that was launched has ended there, and nothing else plays: then the song stops. */
  private playLaunching(whole: Span): boolean {
    let s = whole, fresh: Set<string> | undefined;
    for (let at = this.launcher.due(); at !== undefined && at < s.to - HAIR; at = this.launcher.due()) {
      const from = Math.max(at, s.from), time = timeOf(s, from);
      if (from > s.from + HAIR) { this.playSpan({ ...s, to: from }, { fresh }); fresh = undefined; }
      const ids = new Set(this.launcher.advance(from).map(c => c.track));
      this.arrange();
      this.switchTracks(ids, from, time);
      s = { ...s, from, time, jump: s.jump && from <= s.from + HAIR };
      if (this.launcher.over) {
        const i = this.due.indexOf(whole);
        this.due = [...this.due.slice(0, i), { ...whole, to: from }];
        this.cursor = { beat: from, time, jump: false };
        this.closing = true;
        return false;
      }
      fresh = new Set([...fresh ?? [], ...ids]);
    }
    this.playSpan(s, { fresh });
    return true;
  }
  /** Whether the song stops once all that is handed out has played, as nothing launched is left. */
  private closing = false;

  /**
   * Starts and ends the notes that fall in a span. After a jump, such as a loop going round, the notes still held end first.
   * fresh: the tracks that play something else from here on, which may be under way already, as when one comes back to its timeline. only: the tracks to
   * play, for clips launched for a beat that was handed out already; now: what is late then starts at that time.
   */
  private playSpan(s: Span, { only, fresh, now = 0 }: { only?: ReadonlySet<string>; fresh?: ReadonlySet<string>; now?: number } = {}) {
    const late = (t: number) => Math.max(now, t), parts = only ? this.parts.filter(p => only.has(p.id)) : this.parts;
    if (s.jump && !only) { this.endNotes(() => true, () => s.time); this.host.audio?.stopAll(s.time); }
    for (const p of parts) for (const kind of p.lanes) {
      if (s.jump) this.move(p, kind, laneAt(p.clips, kind, s.from), late(s.time));
      const events = laneEvents(p.clips, kind, s.from, s.to);
      if (!events.length) continue;
      // Where a note starts, its pitch and volume are there with it
      const starts = new Set(kind === 'bend' || kind === 'vol' ? notesStarting(p.clips, s.from, s.to, p.harmony).map(n => n.start) : []);
      for (const e of events) this.move(p, kind, e.value, late(playTimeOf(s, e.beat)), starts.has(e.beat) ? AT_ONCE : undefined);
    }
    for (const p of parts) {
      if (!(p.targets.length || p.frozen)) continue;
      for (const n of notesStarting(p.clips, s.from, s.to, p.harmony)) {
        // Notes end before others start, also when the same pitch is played again before its end
        const t = late(playTimeOf(s, n.start));
        // The clip before may have handed out the same note for the same moment, which cannot be called back: once is enough
        const twice = !!only && this.struck.some(x => x.track === p.id && x.pitch === n.pitch && Math.abs(x.t - t) < TOGETHER);
        if (twice) this.sounding = this.sounding.filter(x => x.track !== p.id || x.pitch !== n.pitch || Math.abs(x.t - t) >= TOGETHER);
        this.endNotes(x => x.track === p.id && (x.end <= n.start || x.pitch === n.pitch), x => late(playTimeOf(s, Math.min(x.end, n.start))));
        if (!twice) {
          for (const id of p.targets) this.host.receiver(id)?.noteOn(n.pitch, n.vel, t, 'track');
          this.played.start(p.id, n.pitch, t, n.vel);
          this.struck.push({ track: p.id, pitch: n.pitch, t });
        }
        this.sounding.push({ track: p.id, targets: p.targets, pitch: n.pitch, end: n.end, t });
      }
    }
    this.endNotes(x => x.end <= s.to && (!only || only.has(x.track)), x => late(playTimeOf(s, Math.max(x.end, s.from))));
    this.playAudio(s, only, fresh);
    if (!only) this.playFrozen(s.from, s.time);
  }

  /** Has the recordings of frozen tracks play where the song is. They hold its swing already, so only the tempo counts. */
  private playFrozen(beat: number, when: number) {
    if (!this.parts.some(p => p.frozen)) return;
    // Counted on from the last place, as a song may have thousands of tempo changes
    const { reached: r } = this, secs = beat >= r.beat ? r.secs + secondsBetween(this.map, r.beat, beat) : secondsBetween(this.map, 0, beat);
    this.reached = { beat, secs };
    for (const p of this.parts) if (p.frozen) this.host.frozen?.follow(p.id, secs, when);
  }
  /** A beat, and how many seconds it is from the first. */
  private reached = { beat: 0, secs: 0 };

  /** Starts the recordings of tracks that were frozen, or whose recording became ready, while the song plays. */
  private catchUpFrozen() {
    const now = this.host.now(), s = this.recent[spanAt(this.recent, now)];
    if (!s || s.to <= s.from) return;
    const t = Math.max(now, s.time);
    this.playFrozen(Math.min(s.to, s.from + (t - s.time) / s.spb), t);
  }

  /** Plays the recordings anew from where the song is, if it plays: those that were not ready before are now. */
  recordingsChanged() { if (this.on && this.cursor.time >= 0) this.restartAudio(); }

  /** Plays again what is scheduled of the recordings, from now on, after their clips were changed while the song plays. */
  private restartAudio() {
    const now = this.host.now(), from = spanAt(this.recent, now), first = this.recent[from];
    if (!first || first.to <= first.from) return;
    this.host.audio?.stopAll(now);
    const t = Math.max(now, first.time), beat = Math.min(first.to, first.from + (t - first.time) / first.spb);
    this.playAudio({ ...first, from: beat, time: t, jump: true });
    for (const s of this.recent.slice(from + 1)) this.playAudio(s);
  }

  /** Starts the recordings due in a span. They do not swing, so their times come from the tempo alone. */
  private playAudio(s: Span, only?: ReadonlySet<string>, fresh?: ReadonlySet<string>) {
    const { audio } = this.host;
    if (!audio) return;
    for (const p of this.parts) {
      if (!p.audio || (only && !only.has(p.id))) continue;
      for (const piece of audioStarting(p.clips, s.from, s.to, this.map, s.jump || !!fresh?.has(p.id), this.tones)) {
        const when = timeOf(s, piece.start);
        audio.play(p.id, piece, when, when + secondsBetween(this.map, piece.start, piece.end));
      }
    }
  }

  /** Moves a lane of a track: bend and modulation go to its modules, volume and pan to its channel strip. */
  private move(part: Part, kind: LaneKind, value: number, t: number, gently?: number) {
    const key = `${part.id}/${kind}`;
    if (value === LANES[kind].rest) this.moved.delete(key); else this.moved.set(key, { part, kind, value });
    if (kind === 'vol' || kind === 'pan') this.host.strip?.(part.id)?.move(kind, value, t, gently);
    else for (const id of part.controls) this.host.receiver(id)?.control?.(kind, value, t, 'track', gently === AT_ONCE);
  }

  /** Puts the lanes right after the song was changed while it plays: painted over, removed, or on an instrument that is new. */
  private refreshLanes() {
    const t = Math.max(this.host.now(), this.cursor.time), before = new Map(this.moved);
    for (const part of this.parts) for (const kind of LANE_KINDS) {
      const { rest } = LANES[kind], was = before.get(`${part.id}/${kind}`), value = laneAt(part.clips, kind, this.cursor.beat);
      if (value !== (was?.value ?? rest) || (was && was.part.controls.join() !== part.controls.join())) this.move(part, kind, value, t);
    }
  }

  /** Puts every lane back to rest when the song stops. */
  private restLanes() {
    for (const { part, kind } of [...this.moved.values()]) {
      const { rest, holds } = LANES[kind];
      if (holds) this.move(part, kind, rest, this.quiet + RING, SETTLE); else this.move(part, kind, rest, this.quiet);
    }
  }

  /** Ends the sounding notes that `which` picks, earliest first, each at time when(it). */
  private endNotes(which: (n: Sounding) => boolean, when: (n: Sounding) => number) {
    const ending = this.sounding.filter(which).sort((a, b) => a.end - b.end);
    if (!ending.length) return;
    this.sounding = this.sounding.filter(n => !ending.includes(n));
    for (const n of ending) {
      this.played.end(n.track, n.pitch, when(n));
      for (const id of n.targets) this.host.receiver(id)?.noteOff(n.pitch, when(n), 'track');
    }
  }

  /** Releases every note, after the last one already scheduled to start. ringing: leaves the recordings of frozen tracks to ring out. */
  private releaseAll(ringing = false) {
    const t = this.quiet = Math.max(this.host.now(), this.cursor.time);
    for (const id of new Set([...this.sounding.flatMap(n => n.targets), ...this.parts.flatMap(p => p.targets)])) {
      this.host.receiver(id)?.allOff(t, 'track');
    }
    this.sounding = [];
    this.struck = [];
    this.played.endAll(t);
    this.host.audio?.stopAll(t);
    if (!ringing) this.host.frozen?.stopAll(t);
  }
}
