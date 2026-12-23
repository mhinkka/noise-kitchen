// The notes held by hand on each track now, however they are played: from a panel on the rack, the piano roll, the computer keyboard or MIDI.
// The engine tells it of every note played live (see AudioHost.notePlayed), and what shows them listens to it (an Observer).
import { trackOf } from '../core/song';

const NONE: ReadonlySet<number> = new Set();

/** Keeps which notes are held. A note played with the sustain pedal down is held until the pedal lifts, as it is in a recording. */
export class HeldNotes {
  /** The notes held on each module, with how hard each was played. */
  private readonly modules = new Map<string, Map<number, number>>();
  /** Those of each track, as last asked for. Emptied at every change. */
  private readonly tracks = new Map<string, ReadonlySet<number>>();
  private readonly listeners = new Set<() => void>();

  /** The pitches held on a track: the same object until something changes. */
  of(trackId: string): ReadonlySet<number> {
    let held = this.tracks.get(trackId);
    if (!held) {
      // Two modules may hear one key, such as KEYS and MIDI-CV: it is held until both let go
      const all = [...this.modules].filter(([id]) => trackOf(id) === trackId).flatMap(([, notes]) => [...notes.keys()]);
      held = all.length ? new Set(all) : NONE;
      this.tracks.set(trackId, held);
    }
    return held;
  }

  /** How hard a note held on a track was played, 0 to 1; 0 for one that is not held. */
  velocityOf(trackId: string, pitch: number): number {
    return Math.max(0, ...[...this.modules].filter(([id]) => trackOf(id) === trackId).map(([, notes]) => notes.get(pitch) ?? 0));
  }

  /** Calls cb whenever a note starts or ends. Returns a function that stops listening. */
  readonly subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => { this.listeners.delete(cb); };
  };

  /** A note played live on a module; velocity 0 is its release. */
  played(moduleId: string, pitch: number, vel: number) {
    const notes = this.modules.get(moduleId) ?? new Map<number, number>();
    if (notes.has(pitch) === vel > 0) return;
    if (vel > 0) notes.set(pitch, vel); else notes.delete(pitch);
    if (notes.size) this.modules.set(moduleId, notes); else this.modules.delete(moduleId);
    this.changed();
  }

  /** A module is taken away, and with it what was held on it. */
  gone(moduleId: string) { if (this.modules.delete(moduleId)) this.changed(); }

  /** Every module is made again, as the audio context is replaced. */
  contextLost() {
    if (!this.modules.size) return;
    this.modules.clear();
    this.changed();
  }

  private changed() {
    this.tracks.clear();
    this.listeners.forEach(cb => cb());
  }
}
