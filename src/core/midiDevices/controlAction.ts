// What a control of a MIDI controller asks of the app, whichever controller it is on. A device turns its own messages into
// these (MidiDevice.action), and ui/controller carries them out.

/** The song's controls that a button can press. */
export type TransportButton = 'play' | 'stop' | 'record' | 'loop' | 'tap';

export type ControlAction =
  /** A knob or fader, counted from 0, moved to value (0–1). */
  | { kind: 'knob' | 'fader'; index: number; value: number }
  /** The knob for browsing turned by some steps, to the right or, below zero, to the left. */
  | { kind: 'browse'; steps: number; shift: boolean }
  /** That knob clicked. */
  | { kind: 'choose' }
  | { kind: 'transport'; button: TransportButton }
  /** A control that asks for nothing now, such as a button let go. */
  | { kind: 'none' };
