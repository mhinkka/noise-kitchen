// What the readers of XM and S3M files share: numbers stored with their low byte first, and the rates a browser can play a sample at. Pure rules.
import { ROOT } from './module';

/** Reads numbers from the bytes of a file; those past its end are 0. */
export class Reader {
  constructor(readonly b: Uint8Array) {}
  byte(at: number) { return this.b[at] ?? 0; }
  signed(at: number) { return (this.byte(at) << 24) >> 24; }
  word(at: number) { return this.byte(at) | (this.byte(at + 1) << 8); }
  long(at: number) { return this.word(at) + this.word(at + 2) * 65536; }
}

/** The rates a browser can play a sample at. */
const SLOWEST = 8000, FASTEST = 96000;

/** The rate a sample is to be kept at, and the note it plays at that, where C4 is to play as many numbers a second as given. One no browser can play is moved by octaves, and the root note with it. */
export function playableRate(atC4: number): { rate: number; root?: number } {
  let rate = atC4, root = ROOT;
  while (rate > FASTEST) { rate /= 2; root -= 12; }
  while (rate < SLOWEST && root < 120) { rate *= 2; root += 12; }
  return { rate: Math.round(rate), ...(root === ROOT ? {} : { root: Math.max(0, root) }) };
}
