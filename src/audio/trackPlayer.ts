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

/** What the wheels send at rest: pitch bend in the middle, modulation down. */
const WHEELS_AT_REST = [[0xe0, 0, 0x40], [0xb0, 1, 0]];

/** Plays notes on the modules a track's clips play. Each note is released where it was started, whatever has changed since. */
export class TrackPlayer {
  private readonly held = new Map<number, NoteReceiver[]>();
  /** The modules whose pedal is down, and those whose wheels were moved. */
  private readonly pedalled = new Set<NoteReceiver>();
  private readonly wheeled = new Set<NoteReceiver>();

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

  /** Releases a note, if it is held. Returns whether it was. */
  off(pitch: number): boolean {
    for (const r of this.held.get(pitch) ?? []) r.noteOff(pitch, this.host.now(), this.source);
    return this.held.delete(pitch);
  }

  /** The sustain pedal. It lifts where it went down, whatever has changed since. */
  sustain(trackId: string, down: boolean) {
    if (down) for (const r of this.host.receivers(trackId)) this.pedalled.add(r);
    for (const r of this.pedalled) r.sustain?.(down, this.host.now());
    if (!down) this.pedalled.clear();
  }

  /** Follows the pitch and modulation wheels, given a message of a MIDI keyboard. Returns whether it was about one. */
  wheels(trackId: string, message: ArrayLike<number>): boolean {
    let heard = false;
    for (const r of this.host.receivers(trackId)) if (r.wheels?.(message)) { heard = true; this.wheeled.add(r); }
    return heard;
  }

  /** Lets go of everything: the notes, the pedal and the wheels. */
  rest() {
    this.allOff();
    this.sustain('', false);
    for (const r of this.wheeled) for (const m of WHEELS_AT_REST) r.wheels?.(m);
    this.wheeled.clear();
  }

  /** Releases every note. */
  allOff() { for (const pitch of [...this.held.keys()]) this.off(pitch); }
}
