// Swing: every second eighth or sixteenth note a little late, as jazz and house are played. The song keeps its notes on
// the straight grid, and only the moment they play moves, so swing can be changed or switched off at any time.

/** How a song swings. unit: the notes it swings, in beats (1/2 for eighths, 1/4 for sixteenths); share: how much of each pair of them the first one takes, where 1/2 is straight. */
export interface Swing { unit: number; share: number }

/** The units there are, and the most swing: past it the second note would hardly have room. */
const UNITS = [0.5, 0.25], MOST = 0.7;

/** The amounts to choose from, from light to a full triplet feel. */
const SHARES: [share: number, label: string][] = [[0.54, 'light'], [0.58, 'medium'], [0.62, 'strong'], [2 / 3, 'triplet']];

/** The swings to choose from, by the notes they swing. */
export const SWINGS: { label: string; choices: { swing: Swing; label: string }[] }[] = UNITS.map(unit => {
  const notes = `1/${4 / unit}`;
  return { label: `Swing ${notes} notes`, choices: SHARES.map(([share, how]) => ({ swing: { unit, share }, label: `${notes} ${how}, ${Math.round(share * 100)}%` })) };
});

/** A swing read back from storage, or undefined if it is none or straight. */
export function sanitizeSwing(x: unknown): Swing | undefined {
  const { unit, share } = (x ?? {}) as Partial<Swing>;
  return typeof unit === 'number' && UNITS.includes(unit) && typeof share === 'number' && share > 0.5 ? { unit, share: Math.min(share, MOST) } : undefined;
}

const HAIR = 1e-4;
const isOn = (beat: number, perBeat: number) => Math.abs(beat * perBeat - Math.round(beat * perBeat)) < HAIR * perBeat;
/** Whether a beat is a place of a triplet that the straight grid does not have. A triplet is even already, so swing leaves it alone. */
const isTriplet = (beat: number) => isOn(beat, 6) && !isOn(beat, 4);

/** Whether a grid is one of triplets, which are played as written whatever the swing. */
export const isTripletGrid = (grid: number) => grid > 0 && isTriplet(grid);

/** A place within a pair, 0–1, with its middle moved from one share to another. */
const bend = (x: number, from: number, to: number) => (x < from ? x * to / from : to + (x - from) * (1 - to) / (1 - from));

function moved(beat: number, unit: number, from: number, to: number): number {
  const pair = 2 * unit, n = Math.floor(beat / pair + 1e-9);
  return (n + bend(Math.max(0, beat / pair - n), from, to)) * pair;
}

/** Where a written beat is played. The first note of each pair stays, the second comes later, and what is between them moves in proportion. */
export const swung = (beat: number, s?: Swing) => (s && !isTriplet(beat) ? moved(beat, s.unit, 0.5, s.share) : beat);

/** The written beat that is played at a beat, for notes recorded to a song that swings. */
export const unswung = (beat: number, s?: Swing) => (s ? moved(beat, s.unit, s.share, 0.5) : beat);
