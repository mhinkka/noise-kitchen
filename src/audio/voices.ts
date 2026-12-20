// Note-to-voice allocation for KEYS and MIDI-CV.
import type { NoteReceiver, NoteSource } from './noteReceiver';

/** What the allocator asks its owner to do with a voice's outputs, at time t on the audio clock. */
export interface VoiceOutputs {
  /**
   * Sets the voice's pitch to MIDI note `note`. With a velocity (0–1) it is a new note, which opens the
   * voice's gate anew (closing it first if open); with null the gate stays as it is.
   */
  play(voice: number, note: number, vel: number | null, t: number): void;
  /** Closes the voice's gate. */
  stop(voice: number, t: number): void;
}

/** One voice. last: the time of the latest thing it was told to do. */
interface Voice { note: number; on: boolean; since: number; last: number }
interface Held { note: number; source: NoteSource }

/**
 * Hands notes to voices. With one voice it is a classic monophonic keyboard: the newest key plays,
 * and letting it go returns the pitch to the key still held, without a new gate. With several, each
 * held note gets its own voice; a new note takes the voice that has been free the longest, or the
 * oldest sounding one when all are busy. A held sustain pedal keeps released notes sounding until it lifts.
 *
 * Notes may be given for a moment a little ahead. Each voice still does things in the order they were
 * given: a live note landing on a voice with something scheduled waits for that, so an earlier
 * note's end cannot cut it off.
 */
export class VoiceAllocator implements NoteReceiver {
  private voices: Voice[] = [];
  /** Notes held by each source, oldest first. */
  private held: Held[] = [];
  private sustain = false;
  private clock = 0;

  constructor(private readonly out: VoiceOutputs, count = 1) { this.setCount(count, 0); }

  get count() { return this.voices.length; }

  /** Changes the number of voices, releasing every note. */
  setCount(n: number, t: number) {
    this.voices.forEach((v, i) => { if (v.on) this.stop(i, t); });
    const old = this.voices;
    this.voices = Array.from({ length: n }, (_, i) => ({ note: -1, on: false, since: 0, last: old[i]?.last ?? 0 }));
    this.held = [];
  }

  /** Whether any voice's gate is open. */
  anyOn() { return this.voices.some(v => v.on); }

  /** Whether voice i's gate is open. */
  isOn(i: number) { return !!this.voices[i]?.on; }

  noteOn(note: number, vel: number, t: number, source: NoteSource) {
    this.held = this.held.filter(h => h.note !== note || h.source !== source).concat({ note, source });
    const vs = this.voices;
    let i = 0;
    if (vs.length > 1) {
      i = vs.findIndex(v => v.note === note && v.on);
      if (i < 0) i = this.pick(v => !v.on);
      if (i < 0) i = this.pick(() => true);
    }
    Object.assign(vs[i], { note, on: true, since: ++this.clock });
    this.out.play(i, note, vel, this.at(i, t));
  }

  noteOff(note: number, t: number, source: NoteSource) {
    const rest = this.held.filter(h => h.note !== note || h.source !== source);
    if (rest.length === this.held.length) return;
    this.held = rest;
    if (this.sustain && source === 'live') return; // the pedal is under the player's foot, not the track's
    this.release(note, t);
  }

  /** The sustain pedal: while down, released keys keep sounding. */
  setSustain(down: boolean, t: number) {
    if (down === this.sustain) return;
    this.sustain = down;
    if (!down) this.releaseLoose(t);
  }

  /** Releases every note of one source at once (MIDI All Notes Off, a lost keyboard focus, or a song that stops). */
  allOff(t: number, source: NoteSource) {
    this.held = this.held.filter(h => h.source !== source);
    if (source === 'live') this.sustain = false;
    this.releaseLoose(t);
  }

  private isHeld(note: number) { return this.held.some(h => h.note === note); }

  /** Releases every sounding note nobody holds. */
  private releaseLoose(t: number) {
    for (const v of [...this.voices]) if (v.on) this.release(v.note, t);
  }

  /** Lets go of a note, unless another source still holds it. */
  private release(note: number, t: number) {
    if (this.isHeld(note)) return;
    const vs = this.voices;
    if (vs.length === 1) {
      const v = vs[0];
      if (!v.on) return;
      const back = this.held[this.held.length - 1]?.note;
      if (back !== undefined) { if (v.note !== back) { v.note = back; this.out.play(0, back, null, this.at(0, t)); } return; }
      this.stop(0, t);
      return;
    }
    vs.forEach((v, i) => { if (v.on && v.note === note) this.stop(i, t); });
  }

  private stop(i: number, t: number) {
    Object.assign(this.voices[i], { on: false, since: ++this.clock });
    this.out.stop(i, this.at(i, t));
  }

  /** The time voice i can do something asked for at t: not before the last thing it was told to do. */
  private at(i: number, t: number) {
    const v = this.voices[i];
    return (v.last = Math.max(v.last, t));
  }

  /** The voice matching ok that changed state longest ago, or −1. */
  private pick(ok: (v: Voice) => boolean) {
    let best = -1;
    this.voices.forEach((v, i) => { if (ok(v) && (best < 0 || v.since < this.voices[best].since)) best = i; });
    return best;
  }
}
