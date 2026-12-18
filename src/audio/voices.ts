// Note-to-voice allocation for KEYS and MIDI-CV.

/** What the allocator asks its owner to do with a voice's outputs. */
export interface VoiceOutputs {
  /** Sets the voice's pitch to MIDI note n; retrigger opens its gate anew (closing it first if open). */
  play(voice: number, note: number, retrigger: boolean): void;
  /** Closes the voice's gate. */
  stop(voice: number): void;
}

interface Voice { note: number; on: boolean; since: number }

/**
 * Hands notes to voices. With one voice it is a classic monophonic keyboard: the newest key plays,
 * and letting it go returns the pitch to the key still held, without a new gate. With several, each
 * held note gets its own voice; a new note takes the voice that has been free the longest, or the
 * oldest sounding one when all are busy. A held sustain pedal keeps released notes sounding until it lifts.
 */
export class VoiceAllocator {
  private voices: Voice[] = [];
  /** Keys physically held, oldest first. */
  private held: number[] = [];
  private sustain = false;
  private clock = 0;

  constructor(private readonly out: VoiceOutputs, count = 1) { this.setCount(count); }

  get count() { return this.voices.length; }

  /** Changes the number of voices, releasing every note. */
  setCount(n: number) {
    this.voices.forEach((v, i) => { if (v.on) this.out.stop(i); });
    this.voices = Array.from({ length: n }, () => ({ note: -1, on: false, since: 0 }));
    this.held = [];
  }

  /** Whether any voice's gate is open. */
  anyOn() { return this.voices.some(v => v.on); }

  /** Whether voice i's gate is open. */
  isOn(i: number) { return !!this.voices[i]?.on; }

  noteOn(n: number) {
    this.held = this.held.filter(x => x !== n).concat(n);
    const vs = this.voices, now = ++this.clock;
    if (vs.length === 1) { Object.assign(vs[0], { note: n, on: true, since: now }); this.out.play(0, n, true); return; }
    let i = vs.findIndex(v => v.note === n && v.on);
    if (i < 0) i = this.pick(v => !v.on);
    if (i < 0) i = this.pick(() => true);
    Object.assign(vs[i], { note: n, on: true, since: now });
    this.out.play(i, n, true);
  }

  noteOff(n: number) {
    if (!this.held.includes(n)) return;
    this.held = this.held.filter(x => x !== n);
    if (this.sustain) return;
    this.release(n);
  }

  /** The sustain pedal: while down, released keys keep sounding. */
  setSustain(down: boolean) {
    if (down === this.sustain) return;
    this.sustain = down;
    if (down) return;
    for (const v of [...this.voices]) if (v.on && !this.held.includes(v.note)) this.release(v.note);
  }

  /** Releases every note at once (MIDI All Notes Off, or a lost keyboard focus). */
  allOff() {
    this.held = [];
    this.sustain = false;
    this.voices.forEach((v, i) => { if (v.on) { v.on = false; v.since = ++this.clock; this.out.stop(i); } });
  }

  private release(n: number) {
    const vs = this.voices;
    if (vs.length === 1) {
      const v = vs[0];
      if (!v.on) return;
      const back = this.held[this.held.length - 1];
      if (back !== undefined) { if (v.note !== back) { v.note = back; this.out.play(0, back, false); } return; }
      if (v.note === n || !this.held.length) { v.on = false; this.out.stop(0); }
      return;
    }
    vs.forEach((v, i) => { if (v.on && v.note === n) { v.on = false; v.since = ++this.clock; this.out.stop(i); } });
  }

  /** The voice matching ok that changed state longest ago, or −1. */
  private pick(ok: (v: Voice) => boolean) {
    let best = -1;
    this.voices.forEach((v, i) => { if (ok(v) && (best < 0 || v.since < this.voices[best].since)) best = i; });
    return best;
  }
}
