import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadTiming } from '../../src/ui/loadTiming';

describe('loadTiming', () => {
  afterEach(() => { loadTiming.hold(false); vi.unstubAllGlobals(); });

  it('waits while the song is changed step by step, and goes on after', async () => {
    vi.stubGlobal('document', { hidden: false, visibilityState: 'visible', addEventListener() {}, removeEventListener() {} });
    const told: string[] = [], ask = (name: string) => loadTiming.ready().then(() => told.push(name));
    await ask('before');
    loadTiming.hold(true);
    const waiting = [ask('first'), ask('second')];
    await new Promise(r => setTimeout(r));
    expect(told).toEqual(['before']);
    loadTiming.hold(false);
    await Promise.all(waiting);
    expect(told).toEqual(['before', 'first', 'second']);
  });
});
