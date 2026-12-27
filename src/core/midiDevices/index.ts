// The MIDI devices the app knows (a registry): to add one, write its subclass of MidiDevice and list it here.
import { MidiDevice } from './midiDevice';
import { MiniLab3 } from './miniLab3';
import type { TaughtPad } from './taughtPads';

export { MidiDevice };
export type { DevicePart } from './midiDevice';
export type { ControlAction, TransportButton } from './controlAction';

/** A class of devices, which knows its own by the name of the port. */
interface DeviceClass { new(port: string): MidiDevice; matches(port: string): boolean }

const KNOWN: readonly DeviceClass[] = [MiniLab3];

/** The device behind a port: one the app knows, or a plain MidiDevice, with the pads it was taught, if any. */
export function deviceFor(port: string, taught?: readonly TaughtPad[]): MidiDevice {
  const Known = KNOWN.find(k => k.matches(port));
  return Known ? new Known(port) : new MidiDevice(port, taught);
}
