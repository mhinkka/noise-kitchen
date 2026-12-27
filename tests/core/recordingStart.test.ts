import { expect, it } from 'vitest';
import { RecordingStart } from '../../src/core/recordingStart';

it('tells once when the wait for the first beat is over, and nothing where there was none', () => {
  const r = new RecordingStart();
  expect([r.seen(1, false, 0), r.seen(1, false, 1), r.seen(1, true, 2), r.seen(1, true, 2.1)]).toEqual([false, false, true, false]);
  expect([r.seen(1, false, 4), r.seen(1, true, 6)]).toEqual([false, false]); // a marked part that the loop comes back to
  expect([r.seen(2, false, 10), r.seen(2, true, 10.05)]).toEqual([false, false]); // no count-in
  expect([r.seen(3, false, 20), r.seen(3, true, 22)]).toEqual([false, true]);
});
