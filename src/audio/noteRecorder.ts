// Recording what is played on an instrument as notes of its track. Modules say what is played live on them
// (see AudioHost.notePlayed); this finds where in the song each note was played, and hands it on when it is
// complete. Who listens writes it into the song (ui/useRecording.ts).
import { quantizeBeat } from '../core/recording';
import type { BeatRange } from '../core/passage';
import type { LanePoint } from '../core/lanes';
import { trackOf, type Note } from '../core/song';
import { beatsIn } from '../core/songTime';
import { isTripletGrid, unswung } from '../core/swing';
import { stepAt, type Grid } from '../core/timeline';
import type { Transport } from './transport';

/** The track whose instrument is played and recorded, if any, and whether recording is going on. */
export interface RecorderState { armed: string | null; recording: boolean }
/** Complete notes, with their starts in beats from the start of the song. take: counts the recordings made; rounds: for each note, in which round of the loop it was played, from 0. */
export interface Recorded { trackId: string; notes: Note[]; take: number; rounds: number[] }

/**
 * Moves of a wheel, as points with their beats in the song, written over what the lane held from just after `from` up to the last.
 * kind: which wheel, as the lane it goes into; take, round: as for notes.
 */
export interface RecordedLane { trackId: string; kind: WheelKind; from: number; points: LanePoint[]; take: number; round: number }
/** The wheels of a MIDI keyboard that are recorded: pitch bend, in semitones, and modulation, 0 to 1. */
export type WheelKind = 'bend' | 'mod';

/** A key held down. at: the beat where it was heard; start: that beat as it is written, when the song swings; time: when it was heard, on the audio clock. */
interface Held { at: number; start: number; time: number; vel: number; round: number }
/** A note that is complete. played: the beat where it was released; next: it belongs to the loop's next round. */
interface Waiting { note: Note; played: number; next: boolean; round: number }

/** The shortest note recorded, in beats: a tap shorter than this is easily lost sight of. */
const SHORTEST = 1 / 16;
/** How long before the first beat a note still counts as played on it, in beats. */
export const EARLY = 0.5;
/** The least that a note may come too early for the first beat of a stretch recorded within the song, in beats: hands are not exact. */
const HASTE = 0.1;
/** The most the speakers' delay is made up for, in seconds. Longer readings are not to be trusted. */
const MAX_DELAY = 0.4;
/** Wheel moves closer together than this, in beats, keep only the last: a wheel sends far more than anyone hears. */
const WHEEL_STEP = 1 / 48;

/** The same pitch twice within this time is one key heard by two modules, such as KEYS and MIDI-CV, in seconds. */
export const SAME_KEY = 0.005;

/** What the recorder needs from the engine. */
export interface RecorderHost {
  /** The time on the audio clock. */
  now(): number;
  /** How late the speakers are behind that, in seconds: people play along to what they hear. */
  delay(): number;
}

/** When what is played at audio time t was heard: people play along to the speakers, which are late. */
export const heardAt = (host: RecorderHost, t: number) => t - Math.min(MAX_DELAY, Math.max(0, host.delay()));

/** How long nothing must have been played after a recording before a note starts another by itself, in seconds. */
export const RESTED = 2;

/** Records the armed track. The engine tells it every note played live, and runs it on the module clock. */
export class NoteRecorder {
  private current: RecorderState = { armed: null, recording: false };
  private held = new Map<number, Held>();
  private waiting: Waiting[] = [];
  private grid: Grid = 0;
  private take = 0;
  /** Which beat is at a time before the song starts, for a recording that a note began. */
  private before?: (t: number) => number;
  /** Told of the first note while nothing is recorded (see awaitNote). */
  private awaits?: (heard: number) => void;
  /** When something was last played, or a recording ended, once there was one. */
  private busy = -Infinity;
  /** The beats of the song that are recorded, if not all. */
  private bounds?: BeatRange;
  private readonly listeners = new Set<() => void>();
  private readonly writers = new Set<(r: Recorded) => void>();
  private readonly laneWriters = new Set<(r: RecordedLane) => void>();
  /** The wheel moves not yet handed on, and the beat each wheel's lane is written over from. */
  private wheels = new Map<WheelKind, { from: number; round: number; points: LanePoint[]; last?: { time: number; value: number } }>();

  /** How often the song went back while it was recorded, as a loop does, and where it was when. */
  private went = { rounds: 0, time: -Infinity, beat: -Infinity };

  constructor(private readonly host: RecorderHost, private readonly transport: Transport) {
    // The song stopping ends a recording too
    transport.subscribe(() => { if (this.current.recording && !transport.playing) this.stop(); });
  }

  /** How many recordings were made, the one going on included. */
  get takes() { return this.take; }

  /** The round of the loop that is being recorded, from 0. */
  get round() { return this.went.rounds; }

  /** The beat heard now, as it is written in a song that swings; undefined while nothing is recorded, or not yet or no longer. */
  placeNow(): number | undefined {
    const { startsAt, tempo } = this.transport, time = this.heardAt(this.host.now());
    if (!this.current.recording || startsAt === undefined || time < startsAt) return undefined;
    const beat = unswung(this.transport.beatOf(time), tempo.swing);
    return this.bounds && (beat >= this.bounds.to || beat < this.bounds.from) ? undefined : beat;
  }

  /** What it is doing now: the same object until that changes. */
  readonly state = () => this.current;
  /** Calls cb whenever the state changes. Returns a function that stops listening. */
  readonly subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => { this.listeners.delete(cb); };
  };
  /** Calls cb with notes as they are complete. Returns a function that stops listening. */
  readonly onNotes = (cb: (r: Recorded) => void) => {
    this.writers.add(cb);
    return () => { this.writers.delete(cb); };
  };
  /** Calls cb with wheel moves as they are recorded. Returns a function that stops listening. */
  readonly onLanes = (cb: (r: RecordedLane) => void) => {
    this.laneWriters.add(cb);
    return () => { this.laneWriters.delete(cb); };
  };
  private change(next: Partial<RecorderState>) {
    this.current = { ...this.current, ...next };
    this.listeners.forEach(cb => cb());
  }

  /** The grid the starts of recorded notes are moved to, in beats, or 0 to keep them as played. */
  setGrid(grid: Grid) { this.grid = grid; }

  /** Chooses the track to play and record, or none. Another track than before ends a recording. */
  arm(trackId: string | null) {
    if (trackId === this.current.armed) return;
    this.stop();
    this.busy = -Infinity;
    this.change({ armed: trackId });
  }

  /** Starts recording the armed track. To be called before the transport's play, if the song does not play yet. bounds: the beats of the song to record, if not all; before: which beat is at a time before the song starts, if what was played then counts. */
  start(bounds?: BeatRange, before?: (t: number) => number) {
    if (!this.current.armed || this.current.recording) return;
    this.held.clear();
    this.waiting = [];
    this.wheels.clear();
    this.take++;
    this.went = { rounds: 0, time: -Infinity, beat: -Infinity };
    this.bounds = bounds;
    this.before = before;
    this.change({ recording: true });
  }

  /** Says up to which beat the recording goes on, from a moment while it does: it then ends by itself. */
  until(beat: number) { if (this.current.recording) this.bounds = { from: this.bounds?.from ?? 0, to: beat }; }

  /** Ends the recording, with the notes still held. The song plays on. */
  stop() {
    if (!this.current.recording) return;
    for (const pitch of [...this.held.keys()]) this.end(pitch, this.heardAt(this.host.now()));
    this.write(() => true);
    this.writeLanes();
    this.busy = this.host.now();
    this.change({ recording: false });
  }

  /** Forgets the keys held, as their times mean nothing once the audio context is replaced. */
  contextLost() { this.held.clear(); this.busy = -Infinity; }

  /** Calls cb when a note is played on the armed track while nothing is recorded, with the time it was heard: a recording started then has the note. Returns a function that ends it. */
  awaitNote(cb: (heard: number) => void) {
    this.awaits = cb;
    return () => { if (this.awaits === cb) this.awaits = undefined; };
  }

  /** The notes not in the song yet: those just complete, and those held, as long as they have been. */
  sounding(): Note[] {
    const now = this.heardAt(this.host.now()), { loop, tempo } = this.transport;
    return [...this.waiting.map(w => w.note), ...[...this.held].map(([pitch, h]) => ({
      pitch, vel: h.vel, start: Math.max(this.bounds?.from ?? 0, quantizeBeat(h.start, this.grid, loop)), length: Math.max(SHORTEST, unswung(h.at + beatsIn(tempo, h.at, now - h.time), this.swing) - h.start),
    }))];
  }

  /** A note played live on a module at audio time t; velocity 0 is its release. */
  played(moduleId: string, pitch: number, vel: number, t: number) {
    if (trackOf(moduleId) !== this.current.armed) return;
    const time = this.heardAt(t), before = this.held.get(pitch);
    if (!this.current.recording && this.awaits) {
      const rested = t - this.busy >= RESTED;
      if (this.busy > -Infinity) this.busy = t;
      if (vel > 0 && rested) this.awaits(time);
    }
    if (!this.current.recording) return;
    if (vel <= 0) { this.end(pitch, time); return; }
    if (before && Math.abs(time - before.time) < SAME_KEY) return;
    this.end(pitch, time);
    const { startsAt, bpm } = this.transport;
    const early = this.before && (startsAt === undefined || time < startsAt) ? Math.max(0, this.before(time)) : undefined;
    if (early === undefined && (startsAt === undefined || (startsAt - time) * bpm / 60 > EARLY)) return; // during the count-in
    const from = early === undefined ? Math.max(time, startsAt!) : time;
    const at = early ?? this.transport.beatOf(from), start = unswung(at, this.swing);
    if (this.bounds && (start >= this.bounds.to || start < this.bounds.from - this.haste)) return;
    this.held.set(pitch, { at, start, time: from, vel, round: early === undefined ? this.roundAt(from) : 0 });
  }

  /**
   * A wheel moved live on a module at audio time t: a bend in semitones, or modulation from 0 to 1. A move during the count-in counts
   * from the first beat, so the lane starts where the wheel is.
   */
  wheel(moduleId: string, kind: WheelKind, value: number, t: number) {
    if (!this.current.recording || trackOf(moduleId) !== this.current.armed) return;
    const time = this.heardAt(t), { startsAt } = this.transport;
    if (startsAt === undefined) return;
    let w = this.wheels.get(kind);
    // The same move heard by two modules, such as KEYS and MIDI-CV
    if (w?.last && w.last.value === value && Math.abs(time - w.last.time) < SAME_KEY) return;
    const beat = unswung(this.transport.beatOf(Math.max(time, startsAt)), this.transport.tempo.swing);
    if ((this.bounds && (beat >= this.bounds.to || beat < this.bounds.from)) || !Number.isFinite(beat)) return;
    // Back to an earlier beat, as the loop went round: what was gathered is written first, and the new round starts afresh
    if (w && beat < (w.points[w.points.length - 1]?.[0] ?? w.from) - 1e-6) {
      this.writeLanes();
      w = { from: beat - 1e-6, round: w.round + 1, points: [] };
    }
    const round = this.roundAt(Math.max(time, startsAt)), points = w?.points ?? [], prev = points[points.length - 1];
    if (prev && beat - prev[0] < WHEEL_STEP) points[points.length - 1] = [prev[0], value];
    else points.push([beat, value]);
    this.wheels.set(kind, { from: w?.from ?? beat - 1e-6, round, points, last: { time, value } });
  }

  /** Which round of the loop something heard at a time belongs to. */
  private roundAt(time: number): number {
    const { went } = this, beat = this.transport.beatOf(time);
    if (time < went.time) return beat > went.beat + 1e-6 ? went.rounds - 1 : went.rounds;
    this.went = { rounds: went.rounds + (beat < went.beat - 1e-6 ? 1 : 0), time, beat };
    return this.went.rounds;
  }

  /** How much too early a note may come for the first beat that is recorded, in beats: half a step of the grid, if there is one. */
  private get haste() { return Math.max(HASTE, Math.min(EARLY, stepAt(this.bounds?.from ?? 0, this.grid) / 2)); }

  /** Whether the song has played past the last beat to record, with no loop to bring it back. */
  private get past() {
    const { bounds, transport } = this, time = this.heardAt(this.host.now());
    return !!bounds && this.current.recording && !transport.passage && !transport.loop && transport.startsAt !== undefined
      && time >= transport.startsAt && transport.beatOf(time) >= bounds.to;
  }

  /** Hands on the notes and wheel moves that are due, and ends a recording of a stretch once it is over. The song plays on. */
  advance() {
    if (this.past) { this.stop(); return; }
    const now = this.heardAt(this.host.now()), { startsAt } = this.transport;
    if (this.current.recording && startsAt !== undefined && now >= startsAt) this.roundAt(now);
    this.writeLanes();
    if (!this.waiting.length) return;
    // A note moved later by the grid, or to the loop's next round, must not be in the song before the song has
    // passed its place: the track would play what was only just heard
    const { scheduled } = this.transport;
    this.write(w => scheduled < w.played || (!w.next && w.note.start <= scheduled));
  }

  /** The swing to take out of what is played, so that it is written straight and swings when it plays. Triplets are played as they are written. */
  private get swing() { return isTripletGrid(stepAt(0, this.grid)) ? undefined : this.transport.tempo.swing; }

  private heardAt(t: number) { return heardAt(this.host, t); }

  /** Completes a held note that ended at `time`. */
  private end(pitch: number, time: number) {
    const h = this.held.get(pitch);
    if (!h) return;
    this.held.delete(pitch);
    const { bounds } = this, { loop } = this.transport;
    const start = Math.max(bounds?.from ?? 0, quantizeBeat(h.start, this.grid, loop));
    if (bounds && start >= bounds.to) return; // meant for the beat after the last
    // Measured in time, as a note held while the loop goes round ends on an earlier beat than it starts
    let length = Math.max(SHORTEST, unswung(h.at + beatsIn(this.transport.tempo, h.at, time - h.time), this.swing) - h.start);
    if (loop && h.start < loop.end) length = Math.min(length, Math.max(SHORTEST, loop.end - h.start));
    if (bounds) length = Math.min(length, Math.max(SHORTEST, bounds.to - start));
    const next = h.start - start > stepAt(h.start, this.grid) / 2 + 1e-6;
    this.waiting.push({ note: { pitch, start, length, vel: h.vel }, played: this.transport.beatOf(time), next, round: h.round + (next ? 1 : 0) });
  }

  /** Hands on the wheel moves gathered. The next ones are written over from the last of these, so nothing old is left between them. */
  private writeLanes() {
    const trackId = this.current.armed;
    for (const [kind, w] of this.wheels) {
      if (!w.points.length) continue;
      const last = w.points[w.points.length - 1];
      if (trackId) {
        const out: RecordedLane = { trackId, kind, from: w.from, points: w.points, take: this.take, round: w.round };
        this.laneWriters.forEach(cb => cb(out));
      }
      this.wheels.set(kind, { from: last[0] + 1e-6, round: w.round, points: [], last: w.last });
    }
  }

  private write(due: (w: Waiting) => boolean) {
    const ready = this.waiting.filter(due);
    if (!ready.length || !this.current.armed) return;
    this.waiting = this.waiting.filter(w => !ready.includes(w));
    const out: Recorded = { trackId: this.current.armed, notes: ready.map(w => w.note), take: this.take, rounds: ready.map(w => w.round) };
    this.writers.forEach(cb => cb(out));
  }
}
