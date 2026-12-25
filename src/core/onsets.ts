// Finds where sounds are struck in a recording: the attacks of drums and notes, which stretching (core/stretch.ts) leaves whole and in time.
// Three bands are watched apart, so that a kick is found under a ringing cymbal, and a hi-hat over a bass. Pure rules.

/** How often the level is looked at, and how far back it is compared, in seconds. */
const HOP = 0.002, BEFORE = 0.03;
/** How long a rise may take to count as one attack, in seconds. */
const RISE = 0.008;
/** How many times stronger than before (in energy) a band must get, and how much of the band's loudest it must have. */
const JUMP = 6, FLOOR = 0.004;
/** The least time between two attacks, in seconds. */
const APART = 0.05;
/** The edges between the bands, in hertz. */
const EDGES = [250, 2500];

/** The energy of three bands of a sound, for every hop. */
function bandEnergies(x: Float32Array, rate: number): { hop: number; bands: Float64Array[] } {
  const hop = Math.max(1, Math.round(HOP * rate)), n = Math.floor(x.length / hop), bands = EDGES.concat(0).map(() => new Float64Array(n));
  const [ka, kb] = EDGES.map(f => 1 - Math.exp((-2 * Math.PI * f) / rate));
  // Two one-pole filters in a row for each edge
  let a1 = 0, a2 = 0, b1 = 0, b2 = 0;
  for (let h = 0, i = 0; h < n; h++) {
    let low = 0, mid = 0, high = 0;
    for (const end = i + hop; i < end; i++) {
      const v = x[i];
      a1 += ka * (v - a1); a2 += ka * (a1 - a2);
      b1 += kb * (v - b1); b2 += kb * (b1 - b2);
      low += a2 * a2; mid += (b2 - a2) ** 2; high += (v - b2) ** 2;
    }
    bands[0][h] = low; bands[1][h] = mid; bands[2][h] = high;
  }
  return { hop, bands };
}

/** A sound struck in a recording. at: when, in seconds; strength: how much louder it gets there, 1 for the strongest of the recording. */
export interface Hit { at: number; strength: number }

/** The frames at which attacks begin, in order. x: one channel; rate: frames a second. */
export const findOnsets = (x: Float32Array, rate: number): number[] => attacks(x, rate).map(a => a.frame);

/** The hits of a recording, in order. */
export function findHits(x: Float32Array, rate: number): Hit[] {
  const all = attacks(x, rate), top = all.reduce((m, a) => Math.max(m, a.rise), 0) || 1;
  return all.map(a => ({ at: a.frame / rate, strength: a.rise / top }));
}

/** The attacks, each with how far its level rises, over all bands. */
function attacks(x: Float32Array, rate: number): { frame: number; rise: number }[] {
  const { hop, bands } = bandEnergies(x, rate), n = bands[0].length;
  const back = Math.round(BEFORE / HOP), rise = Math.round(RISE / HOP);
  /** How strongly each hop starts something, over all bands. */
  const strength = new Float64Array(n), rises = new Float64Array(n);
  // A band that is nearly silent all along, beside the others, starts nothing
  const loudest = Math.max(...bands.map(b => b.reduce((m, v) => Math.max(m, v), 0)));
  for (const b of bands) {
    const top = b.reduce((m, v) => Math.max(m, v), 0), least = Math.max(top * FLOOR, loudest * FLOOR * 0.1);
    if (!(least > 0)) continue;
    for (let h = 0; h < n; h++) {
      let now = 0, was = 0;
      for (let k = 0; k < rise; k++) now = Math.max(now, h + k < n ? b[h + k] : 0);
      if (now < least) continue;
      for (let k = 1; k <= back; k++) was = Math.max(was, h - k >= 0 ? b[h - k] : 0);
      strength[h] = Math.max(strength[h], now / (was + least * 0.1));
      rises[h] += Math.max(0, Math.sqrt(now) - Math.sqrt(was));
    }
  }
  const apart = Math.round(APART / HOP), out: { frame: number; rise: number }[] = [];
  for (let h = 0; h < n; h++) {
    if (strength[h] < JUMP) continue;
    // The strongest of the hops close by; of equal ones the last, as the window reaches the attack before it begins
    let best = h;
    for (let k = h; k < Math.min(n, h + rise + 1); k++) if (strength[k] >= strength[best] * 0.999) best = k;
    out.push({ frame: best * hop, rise: rises[best] });
    h = best + apart;
  }
  return out;
}
