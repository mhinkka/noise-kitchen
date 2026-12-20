// The melody of Pachelbel's Canon, which all three violins play, in stretches of two bars, written in the notation
// of songKit.ts.
// Taken from "Canon per 3 Violini e Basso", edited by Michael Fischer v. Mollard for the Mutopia Project
// (Mutopia-2015/09/02-2047, https://www.mutopiaproject.org), Creative Commons Attribution 4.0
// (https://creativecommons.org/licenses/by/4.0/). Changed: converted from MIDI, and the closing note left out.

/** Two bars of the melody to a line, each 8 beats long. */
export const CANON_MELODY: readonly string[] = [
  '1/ F#5 E5 D5 C#5 B4 A4 B4 C#5',
  '1/ D5 C#5 B4 A4 G4 F#4 G4 E4',
  '0.5/ D4 F#4 A4 G4 F#4 D4 F#4 E4 D4 B3 D4 A4 G4 B4 A4 G4',
  '0.5/ F#4 D4 E4 C#5 D5 F#5 A5 A4 B4 G4 A4 F#4 D4 D5 0.75/ D5 0.25/ C#5',
  '0.25/ D5 C#5 D5 D4 C#4 A4 E4 F#4 D4 D5 C#5 B4 C#5 F#5 A5 B5 G5 F#5 E5 G5 F#5 E5 D5 C#5 B4 A4 G4 F#4 E4 G4 F#4 E4',
  '0.25/ D4 E4 F#4 G4 A4 E4 A4 G4 F#4 B4 A4 G4 A4 G4 F#4 E4 D4 B3 B4 C#5 D5 C#5 B4 A4 G4 F#4 E4 B4 A4 B4 A4 G4',
  '0.5/ F#4 F#5 1/ E5 0.5/ - D5 1/ F#5 B5 A5 B5 C#6',
  '0.5/ D6 D5 1/ C#5 0.5/ - B4 1/ D5 1.5/ D5 0.5/ D5 D5 G5 E5 A5',
  '0.25/ A5 0.125/ F#5 G5 0.25/ A5 0.125/ F#5 G5 A5 A4 B4 C#5 D5 E5 F#5 G5 0.25/ F#5 0.125/ D5 E5 0.25/ F#5 0.125/ F#4 G4 A4 B4 A4 G4 A4 F#4 G4 A4 0.25/ G4 0.125/ B4 A4 0.25/ G4 0.125/ F#4 E4 F#4 E4 D4 E4 F#4 G4 A4 B4 0.25/ G4 0.125/ B4 A4 0.25/ B4 0.125/ C#5 D5 A4 B4 C#5 D5 E5 F#5 G5 A5',
  '0.25/ F#5 0.125/ D5 E5 0.25/ F#5 0.125/ E5 D5 E5 C#5 D5 E5 F#5 E5 D5 C#5 0.25/ D5 0.125/ B4 C#5 0.25/ D5 0.125/ D4 E4 F#4 G4 F#4 E4 F#4 D5 C#5 D5 0.25/ B4 0.125/ D5 C#5 0.25/ B4 0.125/ A4 G4 A4 G4 F#4 G4 A4 B4 C#5 D5 0.25/ B4 0.125/ D5 C#5 0.25/ D5 0.125/ C#5 B4 C#5 D5 E5 D5 C#5 D5 B4 C#5',
  '0.5/ D5 - C#5 - B4 - D5 - D4 - D4 - D4 - E4 -',
  '0.5/ - A4 - A4 - F#4 - A4 - G4 - F#4 - G4 - E5',
  '0.25/ F#5 F#4 G4 F#4 E4 E5 F#5 E5 D5 F#4 D4 B4 A4 A3 G3 A3 B3 B4 C#5 B4 A4 A3 G3 A3 B3 B4 A4 B4 C#5 C#4 B3 C#4',
  '0.25/ D4 D5 E5 D5 C#5 C#4 D4 C#4 B3 B4 A4 B4 C#5 C#4 F#4 E4 D4 D5 E5 G5 F#5 F#4 A4 F#5 D5 G5 F#5 G5 E5 A4 G4 A4',
  '0.25/ F#4 A4 A4 A4 A4 A4 A4 A4 F#4 F#4 F#4 F#4 F#4 F#4 A4 A4 G4 G4 G4 D5 D5 D5 D5 D5 D5 D5 B4 B4 A4 A4 E5 C#5',
  '0.25/ A4 F#5 F#5 F#5 E5 E5 E5 E5 D5 D5 D5 D5 A5 A5 A5 A5 B5 B5 B5 B5 A5 A5 A5 A5 B5 B5 B5 B5 C#6 C#5 C#5 C#5',
  '0.25/ D5 0.125/ D4 E4 0.25/ F#4 D4 C#4 0.125/ C#5 D5 0.25/ E5 C#5 B4 0.125/ B3 C#4 0.25/ D4 B3 C#4 0.125/ A4 G4 0.25/ F#4 E4 D4 0.125/ G4 F#4 0.25/ E4 G4 F#4 0.125/ D4 E4 0.25/ F#4 A4 G4 0.125/ B4 A4 0.25/ G4 F#4 E4 0.125/ A4 G4 0.25/ F#4 E4',
  '0.25/ F#4 0.125/ D5 C#5 0.25/ D5 F#4 A4 0.125/ A4 B4 0.25/ C#5 A4 F#4 0.125/ D5 E5 0.25/ F#5 D5 F#5 0.125/ F#5 E5 0.25/ D5 C#5 B4 0.125/ B4 A4 0.25/ B4 C#5 D5 0.125/ F#5 E5 0.25/ D5 F#5 G5 0.125/ D5 C#5 0.25/ B4 B4 A4 E4 A4 A4',
  '1.5/ A4 0.5/ A4 1.5/ D4 0.5/ A4 1/ G4 A4 0.5/ G4 D4 0.75/ D4 0.25/ C#4',
  '0.5/ D4 D5 1/ C#5 B4 A4 0.75/ D4 0.25/ E4 1/ F#4 B4 0.75/ E4 0.25/ E4',
  '0.75/ F#4 0.25/ F#5 F#5 G5 F#5 E5 0.75/ D5 0.25/ D5 D5 E5 D5 C#5 1/ B4 D5 0.25/ D5 C5 B4 C5 0.75/ A4 0.25/ A4',
  '0.75/ A4 0.25/ A5 A5 B5 A5 G5 0.75/ F#5 0.25/ F#5 F#5 G5 F#5 E5 D5 C5 B4 C5 0.75/ A4 0.25/ A4 0.5/ G4 D5 0.75/ C#5 0.25/ C#5',
  '0.5/ D5 1/ D5 C#5 B4 A4 G4 1.25/ F#4 0.25/ E4 1/ E4',
  '0.5/ F#4 1/ F#5 0.5/ E5 D5 1/ D6 0.5/ C6 1/ B5 0.5/ D6 A5 1/ B5 A5',
  '1/ A5 0.75/ A4 0.25/ G4 1/ F#4 0.75/ F#5 0.25/ E5 1.5/ D5 0.5/ D5 1/ D5 C#5',
  '0.5/ D5 D4 C#4 C#5 B4 B3 A3 A4 G4 G5 F#5 F#4 E4 B4 E4 E5',
  '0.5/ F#5 F#4 E4 E5 D5 D4 C#4 C#5 B4 B5 A5 A4 0.75/ G4 0.25/ E5 0.5/ A4 A4',
];
