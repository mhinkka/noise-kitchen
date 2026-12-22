// The time of a tracker module as a song has it: how many rows make a beat, its tempo and the changes of it or its swing, and the beat of every
// tick. A tracker counts ticks to a row and rows to nothing, so four rows are taken for a beat, unless that is too fast or slow. Pure rules.
import { clamp } from '../params';
import { MAX_BPM, MAX_TEMPOS, MIN_BPM, type TempoChange } from '../song';
import { isTripletGrid, type Swing } from '../swing';
import type { HeardRow } from './play';

/** The time of a song. beats: where each tick is, with one more for the end. */
export interface Timing { bpm: number; tempos?: TempoChange[]; swing?: Swing; beats: Float64Array; rowsPerBeat: number }

/** Rows to a beat, the most usual first. */
const ROWS_PER_BEAT = [4, 8, 2];
/** How uneven two rows must be to swing, and the most a song can swing. */
const EVEN = 0.505, MOST_SWING = 0.7;
/** The fewest pairs of rows that make a swing. */
const FEWEST_PAIRS = 8;

/** How far a tick is moved from where a song that swings would take it for a triplet, and leave it: too little to hear, in beats. */
const OFF_TRIPLET = 2e-4;

const tidyBpm = (bpm: number) => clamp(Math.round(bpm * 1000) / 1000, MIN_BPM, MAX_BPM);

/** The rows to a beat with which the least of the song is too fast or too slow. */
function rowsPerBeat(rows: readonly HeardRow[]): number {
  const outside = (n: number) => rows.reduce((secs, r) => { const bpm = 60 * r.rows / (n * r.secs); return secs + (bpm < MIN_BPM || bpm > MAX_BPM ? r.secs : 0); }, 0);
  return ROWS_PER_BEAT.reduce((best, n) => (outside(n) < outside(best) - 1e-6 ? n : best));
}

/** How the rows swing, if they go long and short by turns all through, always as uneven. */
function swingOf(rows: readonly HeardRow[], perBeat: number): Swing | undefined {
  if (perBeat === 8 || rows.length < 2 * FEWEST_PAIRS || rows.some(r => r.rows !== 1)) return undefined;
  const share = rows[0].secs / (rows[0].secs + rows[1].secs);
  if (share < EVEN || share > MOST_SWING) return undefined;
  for (let i = 0; i + 1 < rows.length; i += 2) if (Math.abs(rows[i].secs / (rows[i].secs + rows[i + 1].secs) - share) > 0.002) return undefined;
  return { unit: 1 / perBeat, share };
}

/** Works the time out. Each stretch of rows keeps one tempo: a row, or where that makes too many changes a whole pattern. */
export function timingOf(rows: readonly HeardRow[], ticks: number): Timing {
  const perBeat = rowsPerBeat(rows), beats = new Float64Array(ticks + 1), swing = swingOf(rows, perBeat);
  const lay = (groups: readonly (readonly HeardRow[])[]) => {
    const tempos: TempoChange[] = [];
    let beat = 0;
    for (const g of groups) {
      const secs = g.reduce((t, r) => t + r.secs, 0), length = g.reduce((n, r) => n + r.rows, 0) / perBeat, natural = 60 * length / secs, bpm = tidyBpm(natural);
      // A tempo no song can have leaves the rows their true time, off the grid
      const inside = natural >= MIN_BPM && natural <= MAX_BPM, all = inside ? length : secs * bpm / 60;
      if (tempos[tempos.length - 1]?.bpm !== bpm) tempos.push({ beat: Math.round(beat * 1e6) / 1e6, bpm });
      let done = 0;
      for (const r of g) {
        // Rows that swing lie evenly, and the song moves them as it plays
        const size = swing ? r.rows / perBeat : all * r.secs / secs;
        for (let i = 0; i < r.ticks; i++) {
          const at = beat + done + size * i / r.ticks;
          beats[r.tick + i] = swing && isTripletGrid(at) ? at + OFF_TRIPLET : at;
        }
        done += size;
      }
      beat += all;
    }
    beats[ticks] = beat;
    return tempos;
  };
  const by = (same: (a: HeardRow, b: HeardRow, i: number) => boolean) => rows.reduce<HeardRow[][]>((gs, r, i) => {
    const g = gs[gs.length - 1];
    if (g && same(g[g.length - 1], r, i)) g.push(r); else gs.push([r]);
    return gs;
  }, []);
  let tempos = lay(by(swing ? (_a, _b, i) => i % 2 === 1 : () => false));
  if (tempos.length > MAX_TEMPOS) tempos = lay(by((a, b) => a.order === b.order));
  const [first, ...later] = tempos;
  return { bpm: first?.bpm ?? 125, ...(later.length ? { tempos: later.slice(0, MAX_TEMPOS) } : {}), ...(swing ? { swing } : {}), beats, rowsPerBeat: perBeat };
}
