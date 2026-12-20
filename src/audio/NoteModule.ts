// Base class of the modules that turn notes into voltages: KEYS, MIDI-CV and TRACK IN.
import { AudioModule, type AudioHost } from './AudioModule';
import { voiceCount } from '../core/voiceCount';
import type { NoteReceiver, NoteSource } from './noteReceiver';
import { VoiceAllocator } from './voices';

/** How long a gate voltage is low before a new note, in seconds, so that an input that reads the voltage sees it rise again. */
const GATE_GAP = 0.001;

/**
 * A module that plays notes, with one voice or several. It hands each note to a voice; the subclass sets
 * that voice's outputs in play() and stop() (a template method). It runs several voices while its Poly button
 * (parameter "poly"), if it has one, is on or a polyphonic jack is patched: as many as the cable carries (see
 * core/voiceCount.ts), or the ones with jacks of their own.
 */
export abstract class NoteModule extends AudioModule implements NoteReceiver {
  protected readonly voices: VoiceAllocator;
  /** The pitches played live that still sound, and of those the ones only the sustain pedal holds. */
  private readonly live = new Set<number>();
  private readonly pedalled = new Set<number>();
  private pedal = false;
  /** When each gate voltage last rose. */
  private readonly rose = new Map<ConstantSourceNode, number>();

  /** jackVoices: how many voices have jacks of their own, which the Poly button runs; polyJacks: the outputs that carry them all on one cable. */
  constructor(host: AudioHost, id: string, params: Record<string, number>,
    private readonly jackVoices: number, private readonly polyJacks: readonly string[]) {
    super(host, id, params);
    this.voices = new VoiceAllocator({
      play: (voice, note, vel, t) => this.play(voice, note, vel, t),
      stop: (voice, t) => this.stop(voice, t),
    }, params.poly >= 0.5 ? jackVoices : 1);
  }

  /** Sets a voice's outputs to a note. With a null velocity only the pitch changes (see VoiceOutputs). */
  protected abstract play(voice: number, note: number, vel: number | null, t: number): void;
  /** Closes a voice's gate. */
  protected abstract stop(voice: number, t: number): void;

  /** Runs as many voices as wanted now. */
  private fitVoices() {
    const want = this.polyJacks.some(p => this.isOutputPatched(p)) ? voiceCount(this.params) : this.params.poly >= 0.5 ? this.jackVoices : 1;
    if (want !== this.voices.count) this.voices.setCount(want, this.ctx.currentTime);
  }

  protected onOutputPatched(port: string) { if (this.polyJacks.includes(port)) this.fitVoices(); }
  protected onParam(k: string, _v: number) { if (k === 'poly' || k === 'v8') this.fitVoices(); }

  /**
   * Opens or closes a voice's gate: its voltage, its channel of the jack P Gate (pg), and its own jack if it has one.
   * Every new note starts with the voltage low for a moment, also when the gate was open or closes at the same time.
   */
  protected setGate(voice: number, gate: ConstantSourceNode, jack: string | undefined, on: boolean, t: number) {
    if (on) {
      gate.offset.setValueAtTime(0, t);
      gate.offset.setValueAtTime(10, t + GATE_GAP);
      this.rose.set(gate, t + GATE_GAP);
    } else gate.offset.setValueAtTime(0, Math.max(t, this.rose.get(gate) ?? 0)); // never before it rose, or it would stay open
    if (jack) this.host.emitGate(this.id, jack, on, t);
    this.sendPolyGate('pg', voice, on, t);
  }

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
