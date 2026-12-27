// The moment a recording begins to take what is played: after its count-in, or once the song reaches the part to record. Pure rules for showing it.

/** A wait shorter than this, in seconds, is only the start of the sound: there was nothing to wait for, so nothing needs to tell its end. */
const WAIT = 0.3;

/** Watches a recording from frame to frame, and says once when the wait for its first beat is over. */
export class RecordingStart {
  private take = 0;
  private since = 0;
  private begun = false;

  /** take: counts the recordings, the one going on included; taking: whether what is heard now is recorded; now: in seconds. Returns whether the recording has just begun after a wait. */
  seen(take: number, taking: boolean, now: number): boolean {
    if (take !== this.take) { this.take = take; this.since = now; this.begun = false; }
    if (this.begun || !taking) return false;
    this.begun = true;
    return now - this.since >= WAIT;
  }
}
