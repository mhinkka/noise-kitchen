// Going through the instruments of a kind on a track: what comes next, and the way back to the one it had.
import { describe, expect, it } from 'vitest';
import { InstrumentTour, type TourShelves, type TourStop } from '../../src/core/instrumentTour';
import type { Patch } from '../../src/core/types';

const patch = (name: string, category = 'Bass'): Patch => ({ name, category, modules: [], cables: [] });
const stopsOf = (names: string, category?: string) => [...names].map((name): TourStop => ({ key: name, name, make: () => ({ ...patch(name), category }) }));
/** Three categories: A–C, D–E and F. */
const SHELVES: Record<string, string> = { Bass: 'ABC', Leads: 'DE', Pads: 'F' };
const shelves: TourShelves = { order: Object.keys(SHELVES), stops: c => stopsOf(SHELVES[c], c) };

/** A track that a tour goes on with. */
function onTrack(has: Patch, now?: string) {
  const tour = new InstrumentTour();
  return {
    has: () => has, put: (p: Patch) => { has = p; },
    step(by: 1 | -1, track = 't', across = false) { const s = tour.step(track, has, shelves, now, by, across)!; has = s.instrument; now = s.name; tour.landed(has); return s; },
  };
}

describe('InstrumentTour', () => {
  it('goes round both ways, and tells the place', () => {
    const t = onTrack(patch('B'), 'B');
    expect([t.step(1), t.step(1), t.step(1)].map(s => [s.name, s.place, s.of, s.first])).toEqual([['C', 3, 3, true], ['A', 1, 3, false], ['B', 2, 3, false]]);
    expect([t.step(-1), t.step(-1)].map(s => s.name)).toEqual(['A', 'C']);
  });
  it('comes back to the very instrument the track had, with its changes', () => {
    const mine = patch('B'), t = onTrack(mine, 'B');
    t.step(1); t.step(-1);
    expect(t.has()).toBe(mine);
  });
  it('gives one that is in no list a place of its own', () => {
    const mine = patch('Unsaved'), t = onTrack(mine);
    expect([1, 1, 1, 1].map(() => t.step(1).name)).toEqual(['A', 'B', 'C', 'Unsaved']);
    expect(t.has()).toBe(mine);
  });
  it('begins again once the track has something else, or on another track', () => {
    const t = onTrack(patch('A'), 'A');
    t.step(1);
    const changed = patch('B');
    t.put(changed);
    expect(t.step(1).first).toBe(true);
    t.step(-1);
    expect(t.has()).toBe(changed);
    expect(t.step(1, 'other').first).toBe(true);
  });
  it('has nowhere to go from the only one', () => {
    expect(new InstrumentTour().step('t', patch('F', 'Pads'), shelves, 'F', 1)).toBeUndefined();
  });
  it('goes from category to category, to where each was left', () => {
    const mine = patch('B'), t = onTrack(mine, 'B'), across = (by: 1 | -1) => { const s = t.step(by, 't', true); return `${s.category} ${s.name} ${s.place}/${s.of}`; };
    expect(across(1)).toBe('Leads D 1/2');
    expect(t.step(1).name).toBe('E');
    expect([across(1), across(1)]).toEqual(['Pads F 1/1', 'Bass B 2/3']);
    expect(t.has()).toBe(mine);
    expect([across(1), across(-1), across(-1)]).toEqual(['Leads E 2/2', 'Bass B 2/3', 'Pads F 1/1']);
  });
  it('comes back to one without a category too', () => {
    const { category: _none, ...mine } = patch('Unsaved'), t = onTrack(mine);
    expect([1, 1, 1, 1].map(() => t.step(1, 't', true).name)).toEqual(['A', 'D', 'F', 'Unsaved']);
    expect(t.has()).toBe(mine);
  });
});
