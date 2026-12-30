// Reads a note as it is written, by the assistant in its tools and by the user in the box of a knob that tunes.

/** The pitch of a note name such as C4, F#3 or Bb2 (C4 is 60), or of a number 0 to 127. */
export function pitchOf(x: unknown): number | undefined {
  if (typeof x === 'number') return Number.isInteger(x) && x >= 0 && x <= 127 ? x : undefined;
  if (typeof x !== 'string') return undefined;
  const m = /^\s*([A-Ga-g])([#♯b♭]?)(-?\d)\s*$/.exec(x);
  if (!m) return undefined;
  const base = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[m[1].toLowerCase() as 'c'];
  const p = (Number(m[3]) + 1) * 12 + base + (m[2] === '#' || m[2] === '♯' ? 1 : m[2] ? -1 : 0);
  return p >= 0 && p <= 127 ? p : undefined;
}

/** What a knob in semitones is to be set to for a typed note. from: the note heard at 0, which may lie between two. undefined for text that names none. */
export function semitonesTo(from: number, text: string): number | undefined {
  const to = pitchOf(text);
  return to === undefined ? undefined : +(to - from).toFixed(3);
}
