// The heads of the tracks stay beside the timeline until there is no room for both.
import { expect, it } from 'vitest';
import { headLayout } from '../../src/ui/tracks/headLayout';

it('is whole in a wide view, compact in a smaller one, and above the timeline on a phone', () => {
  expect([0, 1200, 600, 599, 507, 440, 439, 375].map(w => headLayout(w).kind)).toEqual(['wide', 'wide', 'wide', 'compact', 'compact', 'compact', 'above', 'above']);
  expect(headLayout(375).width).toBe(0);
});

it('leaves smaller heads beside the timeline in a narrower view', () => {
  expect(headLayout(375, 0.7)).toEqual({ kind: 'compact', width: 196 });
  expect(headLayout(700, 1.3).kind).toBe('compact');
});
