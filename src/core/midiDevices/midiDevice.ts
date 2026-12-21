// What the app needs to know about a MIDI device, as a class that fits any of them. A device the app knows better has a
// subclass in a file of its own, listed in index.ts: nothing about one model may be anywhere else.
import { midiChannel, midiKind, MIDI, type MidiData } from '../midiMessage';
import type { ControlAction } from './controlAction';

/** A MIDI device, through one of its ports: many show up as several. This one stands for any device the app does not know. */
export class MidiDevice {
  /** The channel the pads play drums on. Ten is the drum channel of General MIDI, which most pads are set to. */
  protected readonly padChannel: number = 10;
  /** How many knobs and faders it has whose messages the app knows (see action). */
  readonly knobs: number = 0;
  readonly faders: number = 0;

  /** port: the name of the port, as the browser gives it. */
  constructor(readonly port: string) {}

  /** What the device is called in the app. */
  get name(): string { return this.port; }

  /** Whether the port is listened to until the user says otherwise. Some ports speak to other programs in codes that would sound as stray notes. */
  get listens(): boolean { return true; }

  /** Whether the song's tempo is sent to the port until the user says otherwise, as for an arpeggiator that keeps time with it. */
  get followsClock(): boolean { return false; }

  /** Whether a message is a pad being struck, pressed or let go, rather than a key. */
  isPad(d: MidiData): boolean {
    const kind = midiKind(d);
    return midiChannel(d) === this.padChannel && (kind === MIDI.noteOn || kind === MIDI.noteOff || kind === MIDI.keyPressure || kind === MIDI.pressure);
  }

  /** The control on the device that sends a message, as printed on it, such as "Knob 1", if known. */
  controlName(d: MidiData): string | undefined { return this.isPad(d) && midiKind(d) !== MIDI.pressure ? 'Pad' : undefined; }

  /** What a control asks of the app, or undefined for a message that is not one of a control the app knows. */
  action(_d: MidiData): ControlAction | undefined { return undefined; }
}
