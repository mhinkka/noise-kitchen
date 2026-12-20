// Plays a song: keeps the playhead, and hands each track's notes to its instrument a little ahead of time
// with their exact times. The engine runs it on the module clock, before the modules.
import { activeLoop, followsSong, lastBarEnd, trackOf, type Clip, type Song } from '../core/song';
import { notesStarting, songNoteTargets } from '../core/songPlayback';
import type { Passage } from '../core/passage';
import { beatAt, nextSpans, spanAt, timeOf, type Cursor, type Span } from '../core/songTime';
import type { Patch } from '../core/types';
import type { NoteReceiver } from './noteReceiver';
import type { SongClock } from './songClock';

/** How far ahead of the audio clock the song is scheduled, in seconds: longer than a tick, as in the sequencers. */
const LOOKAHEAD = 0.12;
/** How long after pressing Play the first beat sounds, in seconds, so that it is not late. */
const LEAD = 0.05;

/** What the transport needs from the engine. */
export interface TransportHost {
  /** The time on the audio clock. */
  now(): number;
  /** The running module with this engine id, if it plays notes. */
  receiver(id: string): NoteReceiver | undefined;
  /** Whether a recording is under way, which may go on past the end of the song. */
  recording?(): boolean;
}

/** How long stretches already played are remembered, in seconds, for telling where a note heard a moment ago was. */
const MEMORY = 1;

/** A track as the transport plays it. targets: the engine ids of the modules that play its notes. */
interface Part { id: string; clips: readonly Clip[]; targets: readonly string[] }
/** A note that has been started and not yet ended. end: in beats. */
interface Sounding { track: string; targets: readonly string[]; pitch: number; end: number }

/** The song's transport: play, stop and the playhead. Tells its subscribers when any of it changes but the moving playhead. */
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
  private due: readonly Span[] = [];
  private count = 0;
  /** The latest stretches scheduled, for finding the playhead. */
  private recent: Span[] = [];
  private parts: readonly Part[] = [];
  private range: Song['loop'];
  /** The passage playing in place of the song, and where the song stood before it. */
  private part?: Passage;
  private home = 0;
  /** When the last release of every note takes effect: what starts again after it must not start before it. */
  private quiet = 0;
  private tempo = 120;
  private bar = 4;
  private following: ReadonlySet<string> = new Set();
  private moduleIds: readonly string[] = [];
  private sounding: Sounding[] = [];
  private held = new Set<string>();
  private readonly listeners = new Set<() => void>();

  constructor(private readonly host: TransportHost) {}

  get playing() { return this.on; }
  get bpm() { return this.tempo; }
  get spans() { return this.due; }
  get serial() { return this.count; }
  get beatsPerBar() { return this.bar; }
  /** The stretch that loops now, if any. A passage does not loop. */
  get loop() { return this.part ? undefined : this.range; }
  /** The passage playing now, if it is not the song that plays. */
  get passage() { return this.part; }
  /** When the song last started, on the audio clock; undefined until that is known. */
  get startsAt() { return this.begins; }
  /** How many beats were counted in before that. */
  get countIn() { return this.counting; }
  /** The beat up to which notes have been handed out, a little ahead of the playhead. */
  get scheduled() { return this.cursor.beat; }

  /** Calls cb when playing starts or stops, the playhead is moved, or the song changes. Returns a function that stops listening. */
  readonly subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => { this.listeners.delete(cb); };
  };
  private tell() { this.listeners.forEach(cb => cb()); }

  /** Takes over a changed song, while playing too. patch: the song as the engine plays it (see songEnginePatch). */
  setSong(s: Song, patch: Patch) {
    const targets = songNoteTargets(patch);
    this.parts = s.tracks.map(t => ({ id: t.id, clips: t.clips, targets: targets.get(t.id) ?? [] }));
    this.following = new Set(s.tracks.filter(followsSong).map(t => t.id));
    this.moduleIds = patch.modules.map(m => m.id);
    this.range = activeLoop(s);
    this.end = lastBarEnd(s);
    this.tempo = s.bpm;
    this.bar = s.beatsPerBar;
    this.tell();
  }

  /**
   * The beat to stop at by itself: the one play was told, or else the end of the song's last bar. While a loop still
   * holds the playhead, while recording, and in a song without clips, it plays on until it is stopped.
   */
  private get ending() {
    if (this.until !== undefined) return this.until;
    return this.host.recording?.() || (this.range && this.cursor.beat < this.range.end) ? undefined : this.end;
  }

  /** Whether the playhead is at the end of the song or past it, so that Play has nothing to go on with. */
  get atEnd() { return this.ending !== undefined && this.position() >= this.ending; }

  /** Plays on from the playhead, after a count-in of some beats. until: the beat to stop at, in place of the song's end. */
  play(countIn = 0, until?: number) {
    if (this.on) return;
    this.on = true;
    this.until = until;
    this.begins = undefined;
    this.counting = countIn;
    this.held.clear();
    this.cursor = { beat: this.cursor.beat, time: -1, jump: true };
    this.recent = [];
    this.tell();
  }

  /**
   * Plays a passage once, after a count-in of some beats, in place of anything that plays. The song does not loop in it,
   * and has its playhead back where it was when the passage ends or is stopped.
   */
  playPassage(p: Passage, countIn = 0) {
    this.stop();
    this.home = this.cursor.beat;
    this.cursor = { beat: p.from, time: -1, jump: true };
    this.part = p;
    this.play(countIn, p.to);
  }

  /** Changes which track the passage playing lets be heard: one, or all without it. */
  limitPassage(only?: string) {
    if (!this.part || this.part.only === only) return;
    this.part = { ...this.part, only };
    this.tell();
  }

  /** Stops, leaving the playhead where it is, and releases every note. Sequencers that follow the song stop too. */
  stop() {
    if (!this.on) return;
    const beat = this.part ? this.home : this.position();
    if (this.part) this.part = this.until = undefined;
    this.on = false;
    this.releaseAll();
    this.due = [];
    this.recent = [];
    this.count++;
    this.cursor = { beat, time: -1, jump: true };
    this.held = new Set(this.moduleIds.filter(id => this.follows(id)));
    this.tell();
  }

  /** Moves the playhead to a beat, playing on from there if the song plays. A passage ends, as it has its own place. */
  seek(beat: number) {
    if (this.part) this.stop();
    this.releaseAll();
    // What is already scheduled still plays, so the new place follows it
    this.cursor = { beat: Math.max(0, beat), time: this.cursor.time, jump: true };
    this.recent = [];
    this.tell();
  }

  position() { return this.beatOf(this.host.now()); }

  /** The beat that plays at audio time t, which may lie a little back. Before the song starts, the one it starts on. */
  beatOf(t: number) { return (this.on ? beatAt(this.recent, t) : undefined) ?? this.cursor.beat; }

  /** How many beats of the count-in are left, or 0. */
  countdown() {
    if (!this.on || !this.counting) return 0;
    return this.begins === undefined ? this.counting : Math.min(this.counting, Math.max(0, Math.ceil((this.begins - this.host.now()) * this.tempo / 60)));
  }

  /** The modules that play a track's notes. */
  receivers(trackId: string): NoteReceiver[] {
    return (this.parts.find(p => p.id === trackId)?.targets ?? []).flatMap(id => this.host.receiver(id) ?? []);
  }

  follows(id: string) { return this.following.has(trackOf(id) ?? ''); }
  plays(id: string) { return this.on && this.hears(trackOf(id)); }
  /** Whether a track is heard, as far as the passage playing decides. */
  private hears(trackId?: string) { return this.part?.only === undefined || this.part.only === trackId; }
  isHeld(id: string) { return this.held.has(id); }
  release(id: string) { this.held.delete(id); }

  /** Schedules what falls due. The engine calls it at every tick of the module clock, before the modules. */
  advance(now: number) {
    if (!this.on) return;
    let { cursor } = this;
    const { ending } = this;
    if (ending !== undefined && cursor.beat >= ending) {
      // Everything up to the end is scheduled: wait for it to have played
      this.due = [];
      this.count++;
      if (now >= cursor.time) this.stop();
      return;
    }
    if (cursor.time < 0) {
      cursor = { ...cursor, time: Math.max(now + LEAD, this.quiet) + this.counting * 60 / this.tempo };
      this.begins = cursor.time;
    }
    // After a hold-up, such as a tab in the background, the song goes on from where it was
    else if (cursor.time < now) cursor = { ...cursor, time: now + 0.01 };
    const next = nextSpans(cursor, now + LOOKAHEAD, this.tempo, this.loop);
    const last = next.spans[next.spans.length - 1];
    if (ending !== undefined && last && last.from < ending && last.to >= ending) {
      last.to = ending; // exactly, so that nothing on that beat starts
      next.cursor = { beat: ending, time: timeOf(last, ending), jump: false };
    }
    this.cursor = next.cursor;
    this.due = next.spans;
    this.count++;
    this.recent = [...this.recent.slice(spanAt(this.recent, now - MEMORY)), ...next.spans];
    for (const s of next.spans) this.playSpan(s);
    if (ending !== undefined && next.cursor.beat >= ending) this.endNotes(() => true, () => next.cursor.time);
  }

  /** To be called before the audio context is replaced: the song goes on from the same place on the new one. */
  contextLost() {
    const beat = this.position();
    this.sounding = []; // the modules holding them go too
    this.due = [];
    this.recent = [];
    this.quiet = 0; // the new clock starts over
    this.begins = undefined;
    this.counting = 0;
    this.cursor = { beat, time: -1, jump: true };
  }

  /** Starts and ends the notes that fall in a span. After a jump, such as a loop going round, the notes still held end first. */
  private playSpan(s: Span) {
    if (s.jump) this.endNotes(() => true, () => s.time);
    for (const p of this.parts) {
      if (!p.targets.length || !this.hears(p.id)) continue;
      for (const n of notesStarting(p.clips, s.from, s.to)) {
        // Notes end before others start, also when the same pitch is played again before its end
        this.endNotes(x => x.track === p.id && (x.end <= n.start || x.pitch === n.pitch), x => timeOf(s, Math.min(x.end, n.start)));
        for (const id of p.targets) this.host.receiver(id)?.noteOn(n.pitch, n.vel, timeOf(s, n.start), 'track');
        this.sounding.push({ track: p.id, targets: p.targets, pitch: n.pitch, end: n.end });
      }
    }
    this.endNotes(x => x.end <= s.to, x => timeOf(s, Math.max(x.end, s.from)));
  }

  /** Ends the sounding notes that `which` picks, earliest first, each at time when(it). */
  private endNotes(which: (n: Sounding) => boolean, when: (n: Sounding) => number) {
    const ending = this.sounding.filter(which).sort((a, b) => a.end - b.end);
    if (!ending.length) return;
    this.sounding = this.sounding.filter(n => !ending.includes(n));
    for (const n of ending) for (const id of n.targets) this.host.receiver(id)?.noteOff(n.pitch, when(n), 'track');
  }

  /** Releases every note, after the last one already scheduled to start. */
  private releaseAll() {
    const t = this.quiet = Math.max(this.host.now(), this.cursor.time);
    for (const id of new Set([...this.sounding.flatMap(n => n.targets), ...this.parts.flatMap(p => p.targets)])) {
      this.host.receiver(id)?.allOff(t, 'track');
    }
    this.sounding = [];
  }
}
