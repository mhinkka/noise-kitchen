// Going through the instruments of a kind on one track, and from kind to kind, to hear which suits it: which comes next, and the instrument the track had, which comes
// back as it was once the round reaches it again. ui/useInstrumentSteps.ts carries it out. See decision 195.
import { sameCategory } from './categories';
import { instrumentName } from './instrumentInfo';
import { wrap } from './params';
import type { Patch } from './types';

/** An instrument on the way. key: tells it from the others; make: gives a copy for a track. */
export interface TourStop { key: string; name: string; make(): Patch }

/** What there is to go through. order: the categories in turn; stops: the instruments of one. */
export interface TourShelves { order: readonly string[]; stops(category: string): readonly TourStop[] }

/** Where a step leads. category: '' for none; place: its place there among `of` instruments, from 1; first: whether it begins a new round. */
export interface TourStep { name: string; instrument: Patch; category: string; place: number; of: number; first: boolean }

/** The key of an instrument that is in no list, such as one that was never saved. */
const OWN = ' own';

/** What was heard since a round began. at, in: where it is now; left: where each category was left, by its name in small letters. */
interface Round { track: string; began: Patch; beganAt: string; beganIn: string; at: string; in: string; left: Map<string, string>; has?: Patch }

/** One round at a time. After a step, tell it with landed what the track has now: anything else there later begins a new round. */
export class InstrumentTour {
  private round?: Round;

  /**
   * The instrument by steps on from the one a track has, or undefined if there is no other. now: the key of the one it has, if that is among the
   * stops of its category. across: goes to the next category instead, to the instrument last heard there, or else its first.
   */
  step(track: string, has: Patch, shelves: TourShelves, now: string | undefined, by: 1 | -1, across = false): TourStep | undefined {
    const first = !this.round || this.round.track !== track || this.round.has !== has, round = first ? this.begin(track, has, now) : this.round!;
    const category = across ? this.beside(round, shelves.order, by) : round.in;
    if (category === undefined) return undefined;
    const ring = this.ring(round, category, shelves);
    if (ring.length < (across ? 1 : 2)) return undefined;
    const placeOf = (k?: string) => ring.findIndex(s => s.key === k);
    const i = across ? Math.max(0, placeOf(round.left.get(category.toLowerCase()))) : wrap(placeOf(round.at) + by, ring.length), { key, name, make } = ring[i];
    this.round = { ...round, at: key, in: category, left: new Map(round.left).set(round.in.toLowerCase(), round.at) };
    return { name, instrument: key === round.beganAt ? round.began : make(), category, place: i + 1, of: ring.length, first };
  }

  /** Takes the instrument that the track has after the step. */
  landed(has: Patch) { if (this.round) this.round.has = has; }

  private begin(track: string, began: Patch, now = OWN): Round {
    const category = began.category ?? '';
    return { track, began, beganAt: now, beganIn: category, at: now, in: category, left: new Map() };
  }

  /** The category beside the one it is in. The one it began in has a place too, even if nothing else is in it. */
  private beside({ beganIn, in: here }: Round, given: readonly string[], by: 1 | -1): string | undefined {
    const order = given.some(c => sameCategory(c, beganIn)) ? given : [...given, beganIn];
    return order.length < 2 ? undefined : order[wrap(order.findIndex(c => sameCategory(c, here)) + by, order.length)];
  }

  /** The instruments of a category, with the one it began with where that is in no list. */
  private ring({ began, beganAt, beganIn }: Round, category: string, { stops }: TourShelves): readonly TourStop[] {
    const listed = category ? stops(category) : [];
    return beganAt === OWN && sameCategory(category, beganIn) ? [{ key: OWN, name: instrumentName(began), make: () => began }, ...listed] : listed;
  }
}
