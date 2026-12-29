// What was played live lately, kept if the user has recordings start automatically, so that a good take can be written into the song afterwards (Capture).
// The engine tells it every note and wheel, as it does the recorder. What of it is the take is decided in core/capture.ts.
import { barAt } from '../core/bars';
import { PAUSE_BARS, type Played, type PlayedMove, type PlayedNote } from '../core/capture';
import type { SlotTake } from '../core/slotRecording';
import { trackOf } from '../core/song';
import { beatsIn } from '../core/songTime';
import type { Metronome } from './metronome';
import { EARLY, heardAt, SAME_KEY, type RecorderHost, type WheelKind } from './noteRecorder';
import type { Transport } from './transport';

/** For how long what was played is kept, in seconds, and the most notes and wheel moves. */
const KEEP = 600, MOST = 5000;

/** A key held down, with what is known of its note so far. bpm: the tempo of the beats it was counted in, if the song stood still. */
interface Down { note: Omit<PlayedNote, 'secs' | 'end'>; bpm?: number }

/** Beats counted from a note on, where neither the song nor the metronome gives any. songs: how often the song had been started. */
interface Count { starts: number; bpm: number; bar: number; songs: number; run: number }

/** Keeps what is played live, and tells its subscribers when there begins or ceases to be anything (an Observer). */
export class PlayedBuffer {
  private on = false;
  private paused = false;
  private down = new Map<string, Down>();
  private notes: PlayedNote[] = [];
  private moves: PlayedMove[] = [];
  private any = false;
  private count?: Count;
  private counts = 0;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly host: RecorderHost, private readonly transport: Transport, private readonly metronome: Metronome) {}

  /** Whether there is anything to capture. */
  readonly ready = () => this.any;
  /** Calls cb whenever that changes. Returns a function that stops listening. */
  readonly subscribe = (cb: () => void) => { this.listeners.add(cb); return () => { this.listeners.delete(cb); }; };

  /** Starts keeping what is played, or stops and forgets it. */
  keep(on: boolean) {
    if (on === this.on) return;
    this.on = on;
    this.clear();
  }

  /** While a recording goes on nothing is kept, as that writes it already; and what was played before one is forgotten. */
  recording(on: boolean) {
    if (on === this.paused) return;
    this.paused = on;
    this.clear();
  }

  /** Forgets all, as once it is captured, or as another song is opened. */
  clear() {
    this.down.clear();
    this.notes = [];
    this.moves = [];
    this.count = undefined;
    this.told();
  }

  /** What was played, with the notes held now as far as they have sounded. */
  played(): Played {
    const now = heardAt(this.host, this.host.now());
    return { notes: [...this.notes, ...[...this.down.values()].map(d => this.done(d, now))].sort((a, b) => a.time - b.time), moves: this.moves };
  }

  /** A note played live on a module at audio time t; velocity 0 is its release (see AudioHost.notePlayed). */
  note(moduleId: string, pitch: number, vel: number, t: number) {
    const trackId = trackOf(moduleId), key = `${trackId}/${pitch}`, time = heardAt(this.host, t), before = this.down.get(key);
    if (vel > 0 && before && Math.abs(time - before.note.time) < SAME_KEY) return; // one key heard by two modules
    if (before) {
      this.down.delete(key);
      this.notes.push(this.done(before, time));
      const old = this.notes.findIndex(n => n.time > time - KEEP);
      this.notes.splice(0, Math.max(old, this.notes.length - MOST));
    }
    const at = vel > 0 && trackId ? this.placeAt(trackId, time, true) : undefined;
    if (at) this.down.set(key, { note: { ...at.at, pitch, vel }, bpm: at.bpm });
    this.told();
  }

  /** A wheel moved live on a module at audio time t (see AudioHost.wheelMoved). */
  wheel(moduleId: string, kind: WheelKind, value: number, t: number) {
    const trackId = trackOf(moduleId), time = heardAt(this.host, t), at = trackId && this.placeAt(trackId, time);
    if (!at) return;
    const last = this.moves[this.moves.length - 1];
    if (last && last.kind === kind && last.value === value && last.trackId === trackId && time - last.time < SAME_KEY) return;
    this.moves.push({ ...at.at, kind, value });
    if (this.moves.length > MOST) this.moves.splice(0, MOST / 10); // the oldest, some at a time
  }

  /**
   * The beats counted silently at a time, while the song stands still without the metronome. The first note after a pause that ends a take is the first
   * beat of a bar, so that a take captured begins with one. note: whether it is a note, not a wheel, that is played then.
   */
  private counted(time: number, note: boolean): Count {
    const { bpm, bars, runs: songs } = this.transport, bar = barAt(bars, this.transport.position()).length, { count } = this;
    const rested = !this.down.size && time - this.notes.reduce((last, n) => Math.max(last, n.time + n.secs), -Infinity) > PAUSE_BARS * bar * 60 / bpm;
    if (count && count.bpm === bpm && count.bar === bar && count.songs === songs && !(note && rested)) return count;
    const fresh = { starts: time, bpm, bar, songs, run: ++this.counts };
    if (note) this.count = fresh;
    return fresh;
  }

  /** Where something heard at a time was: in the song while it plays, else by the metronome, or in beats counted from the first note. Undefined while nothing is kept, or there is no beat yet. */
  private placeAt(trackId: string, time: number, note = false): { at: Omit<PlayedNote, 'pitch' | 'vel' | 'secs' | 'end'>; bpm?: number } | undefined {
    if (!this.on || this.paused) return undefined;
    const { transport } = this;
    if (!transport.playing) {
      const free = this.metronome.placeAt(time);
      if (free) return { at: { trackId, time, at: free.beat, run: `metronome ${free.run}`, bar: free.bar }, bpm: free.bpm };
      const { starts, bpm, bar, run } = this.counted(time, note);
      return { at: { trackId, time, at: (time - starts) * bpm / 60, run: `counted ${run}`, bar }, bpm };
    }
    const { startsAt, bpm, loop } = transport;
    if (startsAt === undefined || (startsAt - time) * bpm / 60 > EARLY) return undefined;
    const at = transport.beatOf(Math.max(time, startsAt));
    return { at: { trackId, time, at, run: `song ${transport.runs}`, ...(loop && at >= loop.start && at < loop.end ? { loop } : {}), ...this.slotOf(trackId) } };
  }

  /** The clip of the grid that a track plays now. */
  private slotOf(trackId: string): { slot?: SlotTake } {
    const { launcher } = this.transport, now = launcher.state().tracks[trackId]?.now, clip = launcher.clipsOf(trackId)?.[0];
    return now?.scene && clip ? { slot: { trackId, clipId: clip.id, from: now.start } } : {};
  }

  /** A held note, as it is if it ends at a time. */
  private done({ note, bpm }: Down, time: number): PlayedNote {
    const secs = Math.max(0, time - note.time);
    return { ...note, secs, end: note.at + (bpm ? secs * bpm / 60 : beatsIn(this.transport.tempo, note.at, secs)) };
  }

  private told() {
    const any = this.notes.length + this.down.size > 0;
    if (any === this.any) return;
    this.any = any;
    this.listeners.forEach(cb => cb());
  }
}
