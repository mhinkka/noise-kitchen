// How trackers count pitch: in periods, which are lower the higher the pitch is. On the Amiga, and in the XM files that follow it, they are the
// time between two numbers of a sample, so a slide is wider at high notes; in most XM files each semitone has as many. Pure rules (a Strategy).
import { ROOT, ROOT_PERIOD } from './module';

/** A way to count pitch. of: the period of a note; semis: how far a period is above C4, in semitones; low, high: the periods a slide can reach. */
export interface Periods { of(note: number, cents: number): number; semis(period: number): number; low: number; high: number }

const amiga = (low: number, high: number): Periods => ({
  of: (note, cents) => ROOT_PERIOD * 2 ** ((ROOT - note) / 12 - cents / 1200),
  semis: period => 12 * Math.log2(ROOT_PERIOD / Math.max(period, 0.25)), low, high,
});

/** The Amiga's own three octaves. */
export const AMIGA_PERIODS = amiga(113, 856);
/** Those of other trackers that play MOD files. */
export const WIDE_PERIODS = amiga(14, 6848);
/** Those of XM files that count as the Amiga does. */
export const XM_PERIODS = amiga(0.25, 8000);

/** Those of S3M files. */
export const S3M_PERIODS = amiga(16, 8192);

/** The note at period 0 of linear ones, and how many of them make a semitone. */
const TOP = 132, IN_SEMITONE = 16;
/** Those of XM files where every semitone is as wide. */
export const LINEAR_PERIODS: Periods = {
  of: (note, cents) => (TOP - note - cents / 100) * IN_SEMITONE,
  semis: period => TOP - ROOT - period / IN_SEMITONE, low: 0.25, high: 8000,
};
/** The first note, counted with a sample's own shift, that FastTracker 2 does not play. */
export const TOO_HIGH = TOP;
