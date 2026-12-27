// The colours of a controller's pads.
import { expect, it } from 'vitest';
import { padLights } from '../../src/core/padLights';

it('gives drums the colour of their kind, bright when struck, and other pads that of their track', () => {
  const drums = padLights([36, 38, 42], [36, 38, 42], [36]);
  expect(drums.get(36)).toEqual([1, 0, 0]);
  expect(drums.get(42)).toEqual([0, 0.2, 0]);
  expect(padLights([36, 38], [36, 38], [38], '#ff0000')).toEqual(new Map([[36, [0.2, 0, 0]], [38, [1, 0, 0]]]));
});
it('goes by the drum a pad plays, not by the note it sends, and is dark for none', () => {
  const lights = padLights([36, 38, 42], [42, null, 42], [42]);
  expect([...lights]).toEqual([[36, [0, 1, 0]], [38, [0, 0, 0]], [42, [0, 1, 0]]]);
});
