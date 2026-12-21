// The MIDI devices the app knows (a registry): to add one, write its subclass of MidiDevice and list it here.
import { MidiDevice } from './midiDevice';
import { MiniLab3 } from './miniLab3';

export { MidiDevice };
export type { DevicePart } from './midiDevice';
export type { ControlAction, TransportButton } from './controlAction';

/** A class of devices, which knows its own by the name of the port. */
interface DeviceClass { new(port: string): MidiDevice; matches(port: string): boolean }

const KNOWN: readonly DeviceClass[] = [MiniLab3];

/** The device behind a port: one the app knows, or a plain MidiDevice. */
export const deviceFor = (port: string): MidiDevice => new (KNOWN.find(k => k.matches(port)) ?? MidiDevice)(port);
