// Reading the messages a MIDI device sends while it is played: what kind they are, and how they read in words.
import { noteName } from './params';

/** The bytes of one MIDI message. */
export type MidiData = ArrayLike<number>;

/** Kinds of channel messages, as the upper half of their first byte. */
export const MIDI = { noteOff: 0x80, noteOn: 0x90, keyPressure: 0xa0, control: 0xb0, program: 0xc0, pressure: 0xd0, bend: 0xe0 } as const;
/** Controllers with a fixed meaning. From `mode` on they are not controllers but commands, such as All Notes Off. */
export const CC = { modulation: 1, sustain: 64, mode: 120, soundOff: 120, notesOff: 123 } as const;

/** Whether a message belongs to a channel. The others, such as MIDI clock, are for the whole system. */
export const isChannelMessage = (d: MidiData) => d.length > 0 && d[0] >= 0x80 && d[0] < 0xf0;
/** The kind of a channel message: one of MIDI. */
export const midiKind = (d: MidiData) => d[0] & 0xf0;
/** The channel of a channel message, from 1 to 16. */
export const midiChannel = (d: MidiData) => (d[0] & 0x0f) + 1;
/** Whether a message starts a note. A start without velocity is a release. */
export const isNoteOn = (d: MidiData) => midiKind(d) === MIDI.noteOn && d[2] > 0;
/** Whether a message releases a note. */
export const isNoteOff = (d: MidiData) => midiKind(d) === MIDI.noteOff || (midiKind(d) === MIDI.noteOn && !d[2]);
/** Whether a message asks for every note to end. */
export const isAllNotesOff = (d: MidiData) => midiKind(d) === MIDI.control && (d[1] === CC.notesOff || d[1] === CC.soundOff);

/** A channel message in words, for the monitor in Settings: "CC 74 = 64, channel 1". */
export function describeMidi(d: MidiData): string {
  const note = () => noteName(d[1] - 60);
  const what = () => {
    if (isNoteOff(d)) return `${note()} released`;
    switch (midiKind(d)) {
      case MIDI.noteOn: return `${note()} played, velocity ${d[2]}`;
      case MIDI.keyPressure: return `${note()} pressure ${d[2]}`;
      case MIDI.control: return `CC ${d[1]} = ${d[2]}`;
      case MIDI.program: return `Program ${d[1] + 1}`;
      case MIDI.pressure: return `Pressure ${d[1]}`;
      default: return `Pitch bend ${((d[2] << 7) | d[1]) - 8192}`;
    }
  };
  return `${what()}, channel ${midiChannel(d)}`;
}
