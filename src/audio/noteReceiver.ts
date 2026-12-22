// What KEYS, MIDI-CV and any other module that plays notes has in common, so whoever sends the notes (its
// panel, or a track of a song) need not know which module it is.

/**
 * Who plays a note: hands on a keyboard, a track's clips, or the piano roll letting a note be heard while it is
 * edited. Each lets go only of its own notes, so lifting a key does not cut off the same note held by the track.
 * Only live notes are recorded.
 */
export type NoteSource = 'live' | 'track' | 'preview';

/** A module that plays notes. Times are on the audio clock, and may lie a little ahead. */
export interface NoteReceiver {
  /** Starts MIDI note `note` with velocity vel (0–1) at time t. */
  noteOn(note: number, vel: number, t: number, source: NoteSource): void;
  /** Releases a note the source started. */
  noteOff(note: number, t: number, source: NoteSource): void;
  /** Releases every note the source started. */
  allOff(t: number, source: NoteSource): void;
  /** Bends its notes by some semitones, or modulates them from 0 to 1, if it can. atOnce: with no glide, as a note starts there. */
  control?(kind: 'bend' | 'mod', value: number, t: number, source: NoteSource, atOnce?: boolean): void;
  /** The sustain pedal of the live player: while down, notes let go of keep sounding. */
  sustain?(down: boolean, t: number): void;
  /** Follows the wheels of a MIDI keyboard, given one of its messages. Returns whether the message was about a wheel. */
  wheels?(message: ArrayLike<number>): boolean;
}
