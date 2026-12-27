// Finding a loop in a note that is held, and making it seamless: a whole number of rounds of its wave, late in the note, whose end goes on as its start did.
// The end is blended into what came before the start, so that nothing clicks. See decision 165.
import type { Loop } from '../wavFile';
import { hzOf } from './scale';

/** What of a note is its attack, how long a loop is at least and at most, and over how much its end is blended, in seconds. */
const ATTACK = 0.07, SHORTEST = 0.07, LONGEST = 0.6, BLEND = 0.02;
/** How alike the two places must be, 1 being the same, and how much softer the end may be, as a gain. */
const ALIKE = 0.93, SOFTER = 0.7;
/** Where a loop may end, as shares of the note, the best first. */
const ENDS = [1, 0.85, 0.7, 0.55];

/** How alike two stretches of a sound are, and how much louder the first is. */
function compared(x: Float32Array, a: number, b: number, n: number): { alike: number; softer: number } {
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < n; i++) { const u = x[a + i], v = x[b + i]; ab += u * v; aa += u * u; bb += v * v; }
  return aa > 0 && bb > 0 ? { alike: ab / Math.sqrt(aa * bb), softer: Math.sqrt(bb / aa) } : { alike: 0, softer: 0 };
}

/** Where the loop that ends at a place had best start; undefined where the note is not steady before it. round: how long one wave is; blend: how much is compared. All in samples. */
function startFor(x: Float32Array, to: number, rate: number, round: number, blend: number): number | undefined {
  const first = Math.round(ATTACK * rate) + blend;
  let best: number | undefined, most = ALIKE;
  for (let k = Math.max(1, Math.ceil((SHORTEST * rate) / round)); k * round <= LONGEST * rate; k++) {
    // A tone is seldom quite in tune, so a little to either side is looked at too
    for (let off = -3; off <= 3; off++) {
      const from = to - Math.round(k * round * (1 + off * 0.002));
      if (from < first) break;
      const { alike, softer } = compared(x, from - blend, to - blend, blend);
      if (softer >= SOFTER && softer <= 1 / SOFTER && alike > most) { best = from; most = alike; }
    }
  }
  return best;
}

/**
 * The loop of a note, with the sound made to go round in it without a click; undefined where nothing in it is steady enough. x: its one channel, for
 * looking; channels: the sound itself; note: its pitch, as MIDI counts.
 */
export function steadyLoop(x: Float32Array, channels: readonly Float32Array[], rate: number, note: number): { channels: Float32Array[]; loop: Loop } | undefined {
  const round = rate / hzOf(note), blend = Math.round(Math.max(BLEND * rate, round));
  let to = 0, from: number | undefined;
  // From its end to earlier ones, as the end may already be dying away
  for (const share of ENDS) { to = Math.round(share * x.length); from = startFor(x, to, rate, round, blend); if (from !== undefined) break; }
  if (from === undefined) return undefined;
  const start = from;
  return {
    loop: { from: start, to, kind: 'forward' },
    channels: channels.map(c => { const out = c.slice(0, to); for (let i = 0; i < blend; i++) { const by = (i + 1) / blend; out[to - blend + i] = c[to - blend + i] * (1 - by) + c[start - blend + i] * by; } return out; }),
  };
}
