import { describe, expect, it } from 'vitest';
import { PRESETS } from '../../src/presets';
import { EXAMPLE_SONGS } from '../../src/songs';
import { FIRST_INSTRUMENT, FIRST_SONG } from '../../src/ui/welcomeDialog';
import { WelcomeState } from '../../src/ui/welcomeState';

function memory() {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); } };
}

describe('the welcome dialog', () => {
  it('shows at the first visit, until it has been closed', () => {
    const store = memory(), visit = () => new WelcomeState(() => store);
    expect(visit().due(true)).toBe(true);
    // The song is saved by now, so the next visit is no longer new
    expect(visit().due(false)).toBe(true);
    visit().seen();
    expect(visit().due(false)).toBe(false);
    expect(visit().due(true)).toBe(false);
  });

  it('leaves alone those who have used the app before it existed', () => {
    expect(new WelcomeState(memory).due(false)).toBe(false);
  });

  it('waits for the next visit when the first one opens a share link', () => {
    const store = memory(), state = new WelcomeState(() => store);
    expect(state.due(true, true)).toBe(false);
    expect(state.due(false)).toBe(true);
  });

  it('copes with a browser that stores nothing', () => {
    const state = new WelcomeState(() => { throw new Error('blocked'); });
    expect(state.due(true)).toBe(true);
    expect(() => state.seen()).not.toThrow();
  });

  it('offers a song and an instrument that exist', () => {
    expect(EXAMPLE_SONGS.some(s => s.name === FIRST_SONG)).toBe(true);
    expect(PRESETS.some(p => p.name === FIRST_INSTRUMENT)).toBe(true);
  });
});
