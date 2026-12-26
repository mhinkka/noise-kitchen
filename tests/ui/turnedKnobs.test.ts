// Which knobs light up as a MIDI controller turns them.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TurnedKnobs } from '../../src/ui/turnedKnobs';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it('lights a knob until a while after it was last turned, and tells only of changes', () => {
  const k = new TurnedKnobs(), told = vi.fn();
  k.subscribe(told);
  k.touch('t1|vcf1', 'cutoff', 'waits');
  k.touch('t1|vcf1', 'cutoff', 'moves');
  for (let i = 0; i < 5; i++) { vi.advanceTimersByTime(TurnedKnobs.LIT - 100); k.touch('t1|vcf1', 'cutoff', 'moves'); }
  expect([told.mock.calls.length, k.of('t1|vcf1', 'cutoff'), k.of('t1|vcf1', 'res'), k.of('t2|vcf1', 'cutoff')]).toEqual([2, 'moves', undefined, undefined]);
  vi.advanceTimersByTime(TurnedKnobs.LIT);
  expect([told.mock.calls.length, k.of('t1|vcf1', 'cutoff')]).toEqual([3, undefined]);
});

it('lights the sub-patch that a turned knob is in', () => {
  const k = new TurnedKnobs();
  k.touch('t1|sub1/sub2/vco1', 'fine', 'waits');
  expect([k.inside('t1|sub1'), k.inside('t1|sub1/sub2'), k.inside('t1|sub'), k.inside('t1|sub1/sub2/vco1')]).toEqual(['waits', 'waits', undefined, undefined]);
  k.touch('t1|sub1/vcf1', 'res', 'moves');
  expect(k.inside('t1|sub1')).toBe('moves');
});
