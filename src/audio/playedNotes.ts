// The notes the song has just played or is about to, with the exact times they sound, for showing which sound now. The transport writes them
// down as it hands them to the instruments, a little ahead of time. A module that plays notes keeps its own, by who plays them.

/** A note on a track, or of a player. from, to: when it sounds, on the audio clock; to is infinite until its end is known. */
interface Played { track: string; pitch: number; from: number; to: number }

/** For how long a note counts as just struck, in seconds: long enough to see. */
const STRIKE = 0.1;

/** Remembers the notes played for as long as they may still be shown. */
export class PlayedNotes {
  private notes: Played[] = [];

  /** A note starts at time t. */
  start(track: string, pitch: number, t: number) { this.notes.push({ track, pitch, from: t, to: Infinity }); }

  /** The note of this pitch that has no end yet ends at time t. */
  end(track: string, pitch: number, t: number) {
    for (const n of this.notes) if (n.track === track && n.pitch === pitch && n.to === Infinity) n.to = t;
  }

  /** Every note ends at time t, or those of one track, unless it does so before. */
  endAll(t: number, track?: string) { for (const n of this.notes) if (track === undefined || n.track === track) n.to = Math.min(n.to, t); }

  /** The pitches struck on a track just before time t, however short their notes are. */
  struck(track: string, t: number): number[] { return [...new Set(this.notes.filter(n => n.track === track && n.from <= t && t - n.from < STRIKE).map(n => n.pitch))]; }

  /** Forgets the notes that ended before time now, but for those just struck. */
  forget(now: number) {
    const t = now - STRIKE;
    if (this.notes.some(n => n.to <= t)) this.notes = this.notes.filter(n => n.to > t);
  }

  /** Forgets everything, as times mean nothing once the audio context is replaced. */
  clear() { this.notes = []; }

  /** The pitches that sound on a track, or on any, at time t, each once, from the lowest up. */
  at(track: string | undefined, t: number): number[] {
    return [...new Set(this.notes.filter(n => (track === undefined || n.track === track) && n.from <= t && t < n.to).map(n => n.pitch))].sort((a, b) => a - b);
  }
}
