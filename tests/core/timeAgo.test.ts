import { expect, it } from 'vitest';
import { timeAgo } from '../../src/core/timeAgo';

it('tells how long ago something was, in its largest unit', () => {
  const at = (secs: number) => timeAgo(1e12 - secs * 1000, 1e12);
  expect([-60, 0, 4, 5, 59, 60, 3599, 3600, 86_399, 86_400, 3 * 86_400].map(at))
    .toEqual(['just now', 'just now', 'just now', '5 s ago', '59 s ago', '1 min ago', '59 min ago', '1 h ago', '23 h ago', '1 day ago', '3 days ago']);
});
