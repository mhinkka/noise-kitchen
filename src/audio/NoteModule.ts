// Base class of the modules that turn notes into voltages: KEYS, MIDI-CV and TRACK IN.
import { AudioModule, type AudioHost } from './AudioModule';
import { voiceCount } from '../core/voiceCount';
import { Expression } from './expression';
import { noteSignal, type FedSignal } from './fedSignal';
import { LiveNotes } from './liveNotes';
import type { NoteReceiver, NoteSource } from './noteReceiver';
import { PlannedVolts } from './plannedVolts';
import { PlayedNotes } from './playedNotes';
import { VoiceAllocator } from './voices';

/** How long a gate voltage is low before a new note, in seconds, so that an input that reads the voltage sees it rise again. */
const GATE_GAP = 0.001;
/** The MIDI note that is 0 V: C4. */
const ZERO_NOTE = 60;

/**
 * A module that plays notes, with one voice or several. It hands each note to a voice; the subclass sets
 * that voice's outputs in play() and stop() (a template method). It runs several voices while its Poly button
 * (parameter "poly"), if it has one, is on or a polyphonic jack is patched: as many as the cable carries (see
 * core/voiceCount.ts), or the ones with jacks of their own.
 */
export abstract class NoteModule extends AudioModule implements NoteReceiver {
  protected readonly voices: VoiceAllocator;
  private readonly live: LiveNotes;
  /** Pitch bend and modulation. It is behind the jacks Bend and Mod. */
  private readonly expression: Expression;
  private readonly planned = new PlannedVolts();
  /** The notes given to it, by their source, for showing its keys. */
  private readonly played = new PlayedNotes();
  /** When each gate voltage last rose. */
  private readonly rose = new Map<ConstantSourceNode, number>();

  /** jackVoices: how many voices have jacks of their own, which the Poly button runs; polyJacks: the outputs that carry them all on one cable. */
  constructor(host: AudioHost, id: string, params: Record<string, number>,
    private readonly jackVoices: number, private readonly polyJacks: readonly string[]) {
    super(host, id, params);
    this.expression = new Expression({ ctx: host.ctx, own: node => this.own(node), pitches: () => this.pitchVolts() });
    this.output('bend', this.expression.bendJack);
    this.output('mod', this.expression.modJack);
    this.live = new LiveNotes((n, vel, t) => host.notePlayed(id, n, vel, t));
    this.voices = new VoiceAllocator({
      play: (voice, note, vel, t) => { this.planned.set(voice, t, (note - ZERO_NOTE) / 12); this.play(voice, note, vel, t); },
      stop: (voice, t) => this.stop(voice, t),
    }, params.poly >= 0.5 ? jackVoices : 1);
  }

  /** The pitch voltages of all voices, so that bends can be added to them. */
  protected abstract pitchVolts(): readonly AudioParam[];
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
  protected onParam(k: string, v: number) {
    if (k === 'poly' || k === 'v8') this.fitVoices();
    else if (k === 'vib') this.expression.setVibrato(v);
    else if (k === 'range') this.expression.setRange(v);
  }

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

  /** The pitch jacks know what they will play: P V/O every voice, V/Oct the first, and V1, V2 and so on their own. Bends are not in it. So does Mod. */
  plannedVolts(port: string, voice: number, t: number) {
    if (port === 'mod') return this.expression.modAt(t);
    const own = /^v(\d)$/.exec(port);
    return port === 'pv' ? this.planned.at(voice, t) : port === 'voct' ? this.planned.at(0, t) : own ? this.planned.at(+own[1] - 1, t) : undefined;
  }

  /** Starts MIDI note n with velocity 0–1, played live now unless told otherwise. Every new note retriggers a gate. */
  noteOn(n: number, vel = 0.8, t = this.ctx.currentTime, source: NoteSource = 'live') {
    if (source === 'live') {
      this.host.resume();
      this.live.on(n, vel, t);
    }
    this.played.forget(this.ctx.currentTime);
    this.played.start(source, n, t, vel);
    this.voices.noteOn(n, vel, t, source);
  }

  /** Releases MIDI note n. */
  noteOff(n: number, t = this.ctx.currentTime, source: NoteSource = 'live') {
    if (source === 'live') this.live.off(n, t);
    this.played.end(source, n, t);
    this.voices.noteOff(n, t, source);
  }

  /** The sustain pedal: while down, keys let go of keep sounding. */
  sustain(down: boolean, t = this.ctx.currentTime) {
    this.live.sustain(down, t);
    this.voices.setSustain(down, t);
  }

  /** Releases every note of one source. */
  allOff(t = this.ctx.currentTime, source: NoteSource = 'live') {
    if (source === 'live') this.live.allOff(t);
    this.played.endAll(t, source);
    this.voices.allOff(t, source);
  }

  /** Bends the notes by some semitones, or modulates them from 0 to 1. */
  control(kind: 'bend' | 'mod', value: number, t: number, source: NoteSource, atOnce = false) {
    if (kind === 'bend') this.expression.bendBy(value, t, atOnce); else this.expression.modulate(value, t, source);
  }

  /** Follows the wheels of a MIDI keyboard, given one of its messages. Returns whether the message was about a wheel. */
  wheels(d: ArrayLike<number>): boolean {
    const cmd = d[0] & 0xf0, t = this.ctx.currentTime;
    if (cmd === 0xe0) {
      this.expression.turnWheel(Math.max(-1, ((d[2] << 7) | d[1]) / 8192 - 1), t);
      this.host.wheelMoved?.(this.id, 'bend', this.expression.wheelBend, t);
    } else if (cmd === 0xb0 && d[1] === 1) {
      this.expression.modulate(d[2] / 127, t, 'live');
      this.host.wheelMoved?.(this.id, 'mod', d[2] / 127, t);
    } else return false;
    return true;
  }

  /** Lets go of everything played live, when the panel goes away. */
  release() { this.allOff(); }

  /** The notes whose keys are down now, whoever plays them: hands, a track or the piano roll. */
  pitchesNow(): number[] { return this.played.at(undefined, this.ctx.currentTime); }

  /** Its notes and wheels as voltages, for its virtual jacks. */
  fed(jack: string): FedSignal | null {
    const t = this.ctx.currentTime;
    return jack === 'bend' ? { volts: this.expression.bendAt(t) } : jack === 'mod' ? { volts: this.expression.modAt(t) } : noteSignal(this.played, jack, t);
  }

  /** Whether any note is sounding. */
  gateOpen() { return this.voices.anyOn(); }
}
