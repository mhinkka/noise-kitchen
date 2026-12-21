// The length of a bar, which a song keeps in quarter notes, and how it is written, such as 3/4 or 7/8.

/** A bar as it is written: so many of a part of a whole note. */
export interface Meter { beats: number; unit: number }

/** How a bar of some quarter notes is written. */
export function meterOf(beatsPerBar: number): Meter {
  let beats = beatsPerBar, unit = 4;
  while (beats % 1) { beats *= 2; unit *= 2; }
  return { beats, unit };
}

/** A bar's length in words. Two ways to write bars of the same length are both named, as the song does not tell them apart. */
export function meterName(beatsPerBar: number): string {
  const { beats, unit } = meterOf(beatsPerBar), same = beatsPerBar === 3 ? ' or 6/8' : beatsPerBar === 6 ? ' or 12/8' : '';
  return `${beats}/${unit}${same}`;
}

/** The bar lengths to choose from, in quarter notes. */
export const BAR_LENGTHS = [2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 7];

/** The bar lengths to offer for a song, with its own among them, as a MIDI file may have brought another one. */
export const barLengths = (own: number) => (BAR_LENGTHS.includes(own) ? BAR_LENGTHS : [...BAR_LENGTHS, own].sort((a, b) => a - b));
