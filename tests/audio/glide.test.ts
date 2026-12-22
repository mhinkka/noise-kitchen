import { describe, expect, it } from 'vitest';
import { glide, SMOOTH } from '../../src/audio/glide';

/** An audio parameter that remembers what was asked of it. */
function param() {
  const calls: unknown[][] = [];
  const p = { setValueAtTime: (...a: unknown[]) => calls.push(['set', ...a]), setTargetAtTime: (...a: unknown[]) => calls.push(['glide', ...a]) };
  return { p: p as unknown as AudioParam, calls };
}

describe('glide', () => {
  it('glides once sound has been made, and is there at once before', () => {
    const { p, calls } = param();
    glide(p, 0.1, 0);
    glide(p, 0.2, 3);
    glide(p, 0.3, 4, 0.5);
    expect(calls).toEqual([['set', 0.1, 0], ['glide', 0.2, 3, SMOOTH], ['glide', 0.3, 4, 0.5]]);
  });
});
