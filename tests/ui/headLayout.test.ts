// The heads of the tracks stay beside the timeline until there is no room for both.
import { expect, it } from 'vitest';
import { headLayout } from '../../src/ui/tracks/headLayout';

it('is whole in a wide view, compact in a smaller one, and slim on a phone, also held sideways', () => {
  expect([0, 1200, 600, 599, 507, 440, 439, 375].map(w => headLayout(w).kind)).toEqual(['wide', 'wide', 'wide', 'compact', 'compact', 'compact', 'slim', 'slim']);
  expect(headLayout(375).width).toBeLessThan(375 / 2);
  expect([headLayout(800, 1, true), headLayout(375, 0.7, true)].map(x => x.kind)).toEqual(['slim', 'slim']);
});

it('leaves smaller heads beside the timeline in a narrower view', () => {
  expect(headLayout(375, 0.7)).toEqual({ kind: 'compact', width: 196 });
  expect(headLayout(700, 1.3).kind).toBe('compact');
});
