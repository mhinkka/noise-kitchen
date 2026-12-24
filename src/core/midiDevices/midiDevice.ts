// What the app needs to know about a MIDI device, as a class that fits any of them. A device the app knows better has a
// subclass in a file of its own, listed in index.ts: nothing about one model may be anywhere else.
import { CC, midiChannel, midiKind, MIDI, type MidiData } from '../midiMessage';
import type { Light } from '../padLights';
import type { ControlAction } from './controlAction';

/** A group of controls on a device, and what the app does with them, for showing to the user. */
export interface DevicePart { name: string; does: string; has(d: MidiData): boolean }

/** Whether a message is of a certain controller. */
export const isControl = (d: MidiData, ...ccs: number[]) => midiKind(d) === MIDI.control && ccs.includes(d[1]);

/** A MIDI device, through one of its ports: many show up as several. This one stands for any device the app does not know. */
export class MidiDevice {
  /** The channel the pads play drums on. Ten is the drum channel of General MIDI, which most pads are set to. */
  protected readonly padChannel: number = 10;
  /** Whether the app knows this model, rather than taking it as any other. */
  readonly known: boolean = false;
  /** How many knobs and faders it has whose messages the app knows (see action). */
  readonly knobs: number = 0;
  readonly faders: number = 0;

  /** Its controls, in the order to try them. */
  readonly parts: readonly DevicePart[] = [
    { name: 'Keys', does: 'Play the instrument you see.', has: d => !this.isPad(d) && (midiKind(d) === MIDI.noteOn || midiKind(d) === MIDI.noteOff) },
    { name: 'Pads', does: 'If it has pads that send on channel 10, they play the drum kit in the song, whatever the keys play.', has: d => this.isPad(d) },
    { name: 'Pitch and modulation wheels', does: 'Bend the notes, and add vibrato or what else the instrument does with it.', has: d => midiKind(d) === MIDI.bend || isControl(d, CC.modulation) },
    { name: 'Sustain pedal', does: 'Holds the notes after you let go of the keys.', has: d => isControl(d, CC.sustain) },
    { name: 'Knobs and sliders', does: 'Move what you teach them: right-click a knob on screen, choose MIDI learn, then turn one here.', has: d => midiKind(d) === MIDI.control && !isControl(d, CC.modulation, CC.sustain) && d[1] < CC.mode },
  ];
  /** What else is good to know about using it with the app. */
  readonly tips: readonly string[] = [];

  /** port: the name of the port, as the browser gives it. */
  constructor(readonly port: string) {}

  /** What the device is called in the app. */
  get name(): string { return this.port; }

  /** Whether the port is listened to until the user says otherwise. Some ports speak to other programs in codes that would sound as stray notes. */
  get listens(): boolean { return true; }

  /** Whether the song's tempo is sent to the port until the user says otherwise, as for an arpeggiator that keeps time with it. */
  get followsClock(): boolean { return false; }

  /**
   * Whether its arpeggiator stands still until it is told that a song starts, even while the tempo comes. It is then told so while the song is
   * stopped too, and never that it has stopped. Others are not: a drum machine would begin to play by itself.
   */
  get waitsForStart(): boolean { return false; }

  /** Whether a message is a pad being struck, pressed or let go, rather than a key. */
  isPad(d: MidiData): boolean {
    const kind = midiKind(d);
    return midiChannel(d) === this.padChannel && (kind === MIDI.noteOn || kind === MIDI.noteOff || kind === MIDI.keyPressure || kind === MIDI.pressure);
  }

  /** The control on the device that sends a message, as printed on it, such as "Knob 1", if known. */
  controlName(d: MidiData): string | undefined { return this.isPad(d) && midiKind(d) !== MIDI.pressure ? 'Pad' : undefined; }

  /** The part a message comes from, if it is one shown to the user. */
  partOf(d: MidiData): DevicePart | undefined { return this.parts.find(p => p.has(d)); }

  /** Whether the app can write on its display and light its pads through this port, by messages of its maker's own (SysEx). */
  get shows(): boolean { return false; }
  /** The notes of the pads that can be lit. */
  readonly pads: readonly number[] = [];
  /** The messages that show two lines of text on its display. */
  display(_title: string, _text: string): number[][] { return []; }
  /** Whether a message tells that the device has just lit its pads in its own way, so that they have to be lit again. */
  relights(_d: MidiData): boolean { return false; }
  /** The messages that light the pad with a note. */
  padLight(_note: number, _light: Light): number[][] { return []; }

  /** What a control asks of the app, or undefined for a message that is not one of a control the app knows. */
  action(_d: MidiData): ControlAction | undefined { return undefined; }
}
