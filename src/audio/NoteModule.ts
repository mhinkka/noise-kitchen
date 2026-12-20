// Base class of the modules that turn notes into voltages: KEYS, MIDI-CV and TRACK IN.
import { AudioModule, type AudioHost } from './AudioModule';
import type { NoteReceiver, NoteSource } from './noteReceiver';
import { VoiceAllocator } from './voices';

/**
 * A module that plays notes, with one voice or several. It hands each note to a voice; the subclass sets
 * that voice's outputs in play() and stop() (a template method). It runs all its voices while its Poly button
 * (parameter "poly"), if it has one, is on or a polyphonic jack is patched.
 */
export abstract class NoteModule extends AudioModule implements NoteReceiver {
  protected readonly voices: VoiceAllocator;
  /** The pitches played live that still sound, and of those the ones only the sustain pedal holds. */
  private readonly live = new Set<number>();
  private readonly pedalled = new Set<number>();
  private pedal = false;

  /** polyVoices: the number of voices when polyphonic; polyJacks: the outputs that carry them all on one cable. */
  constructor(host: AudioHost, id: string, params: Record<string, number>,
    private readonly polyVoices: number, private readonly polyJacks: readonly string[]) {
    super(host, id, params);
    this.voices = new VoiceAllocator({
      play: (voice, note, vel, t) => this.play(voice, note, vel, t),
      stop: (voice, t) => this.stop(voice, t),
    }, params.poly >= 0.5 ? polyVoices : 1);
  }

  /** Sets a voice's outputs to a note. With a null velocity only the pitch changes (see VoiceOutputs). */
  protected abstract play(voice: number, note: number, vel: number | null, t: number): void;
  /** Closes a voice's gate. */
  protected abstract stop(voice: number, t: number): void;

  /** Runs as many voices as wanted now. */
  private fitVoices() {
    const want = this.params.poly >= 0.5 || this.polyJacks.some(p => this.isOutputPatched(p)) ? this.polyVoices : 1;
    if (want !== this.voices.count) this.voices.setCount(want, this.ctx.currentTime);
  }

  protected onOutputPatched(port: string) { if (this.polyJacks.includes(port)) this.fitVoices(); }
  protected onParam(k: string, _v: number) { if (k === 'poly') this.fitVoices(); }

  /** Starts MIDI note n with velocity 0–1, played live now unless told otherwise. Every new note retriggers a gate. */
  noteOn(n: number, vel = 0.8, t = this.ctx.currentTime, source: NoteSource = 'live') {
    if (source === 'live') {
      this.host.resume();
      this.live.add(n);
      this.pedalled.delete(n);
      this.host.notePlayed(this.id, n, vel, t);
    }
    this.voices.noteOn(n, vel, t, source);
  }

  /** Releases MIDI note n. */
  noteOff(n: number, t = this.ctx.currentTime, source: NoteSource = 'live') {
    if (source === 'live' && this.live.has(n)) { if (this.pedal) this.pedalled.add(n); else this.ended(n, t); }
    this.voices.noteOff(n, t, source);
  }

  /** The sustain pedal: while down, keys let go of keep sounding. */
  sustain(down: boolean, t = this.ctx.currentTime) {
    this.pedal = down;
    if (!down) for (const n of [...this.pedalled]) this.ended(n, t);
    this.voices.setSustain(down, t);
  }

  /** A live note is over: tells so, for a recording. */
  private ended(n: number, t: number) {
    this.live.delete(n);
    this.pedalled.delete(n);
    this.host.notePlayed(this.id, n, 0, t);
  }

  /** Releases every note of one source. */
  allOff(t = this.ctx.currentTime, source: NoteSource = 'live') {
    if (source === 'live') {
      this.pedal = false;
      for (const n of [...this.live]) this.ended(n, t);
    }
    this.voices.allOff(t, source);
  }

  /** Lets go of everything played live, when the panel goes away. */
  release() { this.allOff(); }

  /** Whether any note is sounding. */
  gateOpen() { return this.voices.anyOn(); }
}
