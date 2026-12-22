import { describe, expect, it, vi } from 'vitest';
import { DraftStore } from '../../../src/ui/ai/draft';
import { GuidanceQueue } from '../../../src/ui/ai/guidance';

describe('guidance that waits', () => {
  it('is taken all at once, unless it is too long for now', () => {
    const q = new GuidanceQueue(), told = vi.fn();
    q.subscribe(told);
    q.add('  Softer '); q.add('   '); q.add('No drums');
    expect(q.waiting.map(w => w.text)).toEqual(['Softer', 'No drums']);
    expect(q.take(5)).toBeNull();
    expect(q.take()).toEqual({ text: 'Softer\n\nNo drums', files: [] });
    expect([q.take(), q.waiting.length, told.mock.calls.length]).toEqual([null, 0, 3]);
  });

  it('can be taken back one by one while it waits', () => {
    const q = new GuidanceQueue();
    q.add('A'); q.add('B');
    const [a] = q.waiting;
    expect([q.takeBack(a.id)?.text, q.takeBack(a.id), q.take()?.text]).toEqual(['A', null, 'B']);
  });
});

describe('the draft', () => {
  it('keeps what is typed when something is added', () => {
    const d = new DraftStore();
    d.add('One');
    d.add('Two');
    d.add('');
    expect(d.text).toBe('One\nTwo');
  });
});
