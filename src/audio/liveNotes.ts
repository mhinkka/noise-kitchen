// Which notes are held by hand on a module, so that each is reported once when it starts and once when it ends: what a
// recording is made of. Every module that plays notes has one.

/** Told of a live note: vel is 0–1, where 0 is its end. */
type Report = (pitch: number, vel: number, t: number) => void;

/** The notes played live on one module. Those let go while the sustain pedal is down last until it lifts. */
export class LiveNotes {
  private readonly held = new Set<number>();
  private readonly pedalled = new Set<number>();
  private pedal = false;

  constructor(private readonly report: Report) {}

  /** A key is pressed. */
  on(pitch: number, vel: number, t: number) {
    this.held.add(pitch);
    this.pedalled.delete(pitch);
    this.report(pitch, vel, t);
  }

  /** A key is let go. */
  off(pitch: number, t: number) {
    if (!this.held.has(pitch)) return;
    if (this.pedal) this.pedalled.add(pitch); else this.end(pitch, t);
  }

  /** The sustain pedal goes down, or lifts. */
  sustain(down: boolean, t: number) {
    this.pedal = down;
    if (!down) for (const n of [...this.pedalled]) this.end(n, t);
  }

  /** Every note ends. */
  allOff(t: number) {
    this.pedal = false;
    for (const n of [...this.held]) this.end(n, t);
  }

  private end(pitch: number, t: number) {
    this.held.delete(pitch);
    this.pedalled.delete(pitch);
    this.report(pitch, 0, t);
  }
}
