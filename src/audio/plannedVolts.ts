// The pitches a module has scheduled on its outputs, a little ahead of time, for modules that must know a note before it plays.

/** How many changes of each voice are kept: more than are ever scheduled ahead. */
const KEPT = 16;

/** Remembers voltages as they are scheduled, by voice, and tells what each will be at some moment. */
export class PlannedVolts {
  private readonly voices = new Map<number, { t: number; volts: number }[]>();

  /** A voice changes to a voltage at audio time t. What was scheduled for later is forgotten. */
  set(voice: number, t: number, volts: number) {
    this.voices.set(voice, [...(this.voices.get(voice) ?? []).filter(x => x.t < t), { t, volts }].slice(-KEPT));
  }

  /** The voltage of a voice at audio time t, or undefined before its first note. */
  at(voice: number, t: number): number | undefined {
    let volts: number | undefined;
    for (const x of this.voices.get(voice) ?? []) if (x.t <= t + 1e-6) volts = x.volts;
    return volts;
  }
}
