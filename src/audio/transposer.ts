// Moves the pitches of a sequencer by its Transpose knob, by the note of its track and by a voltage (core/transpose.ts has the knobs and the jack).
import { AS_WRITTEN, TRANSPOSE_JACK } from '../core/transpose';
import type { AudioHost } from './AudioModule';
import type { FedSignal } from './fedSignal';

/** How far the pattern of one sequencer is moved. The module joins the jack to its output, and asks for the rest at every step. */
export class Transposer {
  /** How far the note of the track moves the pitches, in semitones: that of the last one, as a voltage stays after a note. */
  private byNote = 0;

  /** id: the module's engine id. params: its knob values, as they are now. */
  constructor(private readonly host: AudioHost, private readonly id: string, private readonly params: Readonly<Record<string, number>>) {}

  /** How far the knob and the note move a step that begins at audio time t, in volts. */
  at(t: number): number {
    const { trans, track } = this.params;
    if (track < 0.5) return trans / 12;
    this.byNote = (this.host.song.noteAt?.(this.id, t) ?? this.byNote + AS_WRITTEN) - AS_WRITTEN;
    return (trans + this.byNote) / 12;
  }

  /** Forgets the last note, as the sequencer starts anew. */
  reset() { this.byNote = 0; }

  /** A pitch planned for audio time t together with what the jack adds; undefined where either is not known. patched: whether a cable is in the jack. */
  planned(volts: number | undefined, patched: boolean, t: number): number | undefined {
    const moved = patched ? this.host.sourceVolts(this.id, TRANSPOSE_JACK, 0, t) : 0;
    return volts === undefined || moved === undefined ? undefined : volts + moved;
  }

  /** What the note of the track does in place of a voltage at the jack; null while none sounds. now: the audio time. */
  fed(now: number): FedSignal | null {
    const note = this.params.track >= 0.5 ? this.host.song.noteAt?.(this.id, now) : undefined;
    return note === undefined ? null : { volts: (note - AS_WRITTEN) / 12 };
  }
}
