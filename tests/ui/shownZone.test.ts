// Which sample's wave MULTI shows while it plays.
import { expect, it } from 'vitest';
import { ShownZone } from '../../src/ui/multi/shownZone';

let now = 0;
const zones = () => { now = 0; return new ShownZone(() => now); };
const at = (z: ShownZone, t: number, ...a: Parameters<ShownZone['at']>) => { now = t; return z.at(...a); };

it('shows the sample played last while it sounds, and then the chosen one again', () => {
  const z = zones();
  expect(at(z, 0, [], 1, 4)).toBe(1);
  expect(at(z, 10, [{ index: 3, begun: 2 }, { index: 0, begun: 1 }], 1, 4)).toBe(3);
  expect(at(z, 300, [], 1, 4)).toBe(3); // between two hits
  expect(at(z, 2000, [], 1, 4)).toBe(1);
  expect(at(z, 2010, [{ index: 3, begun: 2 }], 1, 2)).toBe(1); // one taken out meanwhile
});

it('stays at the chosen one while the user is at its settings', () => {
  const z = zones(), heard = [{ index: 2, begun: 1 }];
  z.touched();
  expect([at(z, 100, heard, 1, 4), at(z, 5000, heard, 1, 4)]).toEqual([1, 2]);
  z.hover(true);
  expect(at(z, 5100, heard, 1, 4)).toBe(1);
});
