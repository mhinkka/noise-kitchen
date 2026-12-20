// Playing a track's instrument by hand, from outside its modules: the piano roll's keys, the notes heard while
// they are edited, and the computer keyboard of an armed track.
import type { NoteReceiver, NoteSource } from './noteReceiver';

/** What the player needs from the engine. */
export interface TrackPlayerHost {
  /** The modules that play a track's notes. */
  receivers(trackId: string): NoteReceiver[];
  /** The time on the audio clock. */
  now(): number;
  /** Starts audio if the browser has it suspended. */
  resume(): void;
}

/** Plays notes on the modules a track's clips play. Each note is released where it was started, whatever has changed since. */
export class TrackPlayer {
  private readonly held = new Map<number, NoteReceiver[]>();

  constructor(private readonly host: TrackPlayerHost, private readonly source: Exclude<NoteSource, 'track'>) {}

  /** Starts a note. */
  on(trackId: string, pitch: number, vel: number) {
    this.off(pitch);
    const to = this.host.receivers(trackId);
    if (!to.length) return;
    this.host.resume();
    this.held.set(pitch, to);
    for (const r of to) r.noteOn(pitch, vel, this.host.now(), this.source);
  }

  /** Releases a note, if it is held. */
  off(pitch: number) {
    for (const r of this.held.get(pitch) ?? []) r.noteOff(pitch, this.host.now(), this.source);
    this.held.delete(pitch);
  }

  /** Releases every note. */
  allOff() { for (const pitch of [...this.held.keys()]) this.off(pitch); }
}
