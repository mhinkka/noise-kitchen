// Plays a song: keeps the playhead, and hands each track's notes to its instrument a little ahead of time
// with their exact times. The engine runs it on the module clock, before the modules.
import { trackOf, followsSong, type Clip, type Song } from '../core/song';
import { notesStarting, songNoteTargets } from '../core/songPlayback';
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
}

/** A track as the transport plays it. targets: the engine ids of the modules that play its notes. */
interface Part { id: string; clips: readonly Clip[]; targets: readonly string[] }
/** A note that has been started and not yet ended. end: in beats. */
interface Sounding { track: string; targets: readonly string[]; pitch: number; end: number }

/** The song's transport: play, stop and the playhead. Tells its subscribers when any of it changes but the moving playhead. */
export class Transport implements SongClock {
  /** Where scheduling goes on from; time is −1 until it is known (see begin). */
  private cursor: Cursor = { beat: 0, time: -1, jump: true };
  private on = false;
  private due: readonly Span[] = [];
  private count = 0;
  /** The latest stretches scheduled, for finding the playhead. */
  private recent: Span[] = [];
  private parts: readonly Part[] = [];
  private loop: Song['loop'];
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
    this.loop = s.loop;
    this.tempo = s.bpm;
    this.bar = s.beatsPerBar;
    this.tell();
  }

  /** Plays on from the playhead. */
  play() {
    if (this.on) return;
    this.on = true;
    this.held.clear();
    this.cursor = { beat: this.cursor.beat, time: -1, jump: true };
    this.recent = [];
    this.tell();
  }

  /** Stops, leaving the playhead where it is, and releases every note. Sequencers that follow the song stop too. */
  stop() {
    if (!this.on) return;
    const beat = this.position();
    this.on = false;
    this.releaseAll();
    this.due = [];
    this.recent = [];
    this.count++;
    this.cursor = { beat, time: -1, jump: true };
    this.held = new Set(this.moduleIds.filter(id => this.follows(id)));
    this.tell();
  }

  /** Moves the playhead to a beat, playing on from there if the song plays. */
  seek(beat: number) {
    this.releaseAll();
    // What is already scheduled still plays, so the new place follows it
    this.cursor = { beat: Math.max(0, beat), time: this.cursor.time, jump: true };
    this.recent = [];
    this.tell();
  }

  position() {
    return (this.on ? beatAt(this.recent, this.host.now()) : undefined) ?? this.cursor.beat;
  }

  follows(id: string) { return this.following.has(trackOf(id) ?? ''); }
  isHeld(id: string) { return this.held.has(id); }
  release(id: string) { this.held.delete(id); }

  /** Schedules what falls due. The engine calls it at every tick of the module clock, before the modules. */
  advance(now: number) {
    if (!this.on) return;
    let { cursor } = this;
    if (cursor.time < 0) cursor = { ...cursor, time: now + LEAD };
    // After a hold-up, such as a tab in the background, the song goes on from where it was
    else if (cursor.time < now) cursor = { ...cursor, time: now + 0.01 };
    const next = nextSpans(cursor, now + LOOKAHEAD, this.tempo, this.loop);
    this.cursor = next.cursor;
    this.due = next.spans;
    this.count++;
    this.recent = [...this.recent.slice(spanAt(this.recent, now)), ...next.spans];
    for (const s of next.spans) this.playSpan(s);
  }

  /** To be called before the audio context is replaced: the song goes on from the same place on the new one. */
  contextLost() {
    const beat = this.position();
    this.sounding = []; // the modules holding them go too
    this.due = [];
    this.recent = [];
    this.cursor = { beat, time: -1, jump: true };
  }

  /** Starts and ends the notes that fall in a span. After a jump, such as a loop going round, the notes still held end first. */
  private playSpan(s: Span) {
    if (s.jump) this.endNotes(() => true, () => s.time);
    for (const p of this.parts) {
      if (!p.targets.length) continue;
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
    const t = Math.max(this.host.now(), this.cursor.time);
    for (const id of new Set([...this.sounding.flatMap(n => n.targets), ...this.parts.flatMap(p => p.targets)])) {
      this.host.receiver(id)?.allOff(t, 'track');
    }
    this.sounding = [];
  }
}
