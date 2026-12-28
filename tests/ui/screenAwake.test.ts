// The screen stays on while a song is presented: when the browser is asked for it, and when it is let go.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AWAKE_AFTER, ScreenAwake } from '../../src/ui/present/screenAwake';

/** A lock of a browser that can also end by itself. */
class FakeLock extends EventTarget {
  held = true;
  release = async () => { this.end(); };
  end() { this.held = false; this.dispatchEvent(new Event('release')); }
}
/** A page that can go out of sight. */
class FakePage extends EventTarget {
  visibilityState: DocumentVisibilityState = 'visible';
  show(on: boolean) { this.visibilityState = on ? 'visible' : 'hidden'; this.dispatchEvent(new Event('visibilitychange')); }
}

describe('ScreenAwake', () => {
  let locks: FakeLock[], page: FakePage, awake: ScreenAwake;
  const held = () => locks.filter(l => l.held).length;
  const settle = () => vi.advanceTimersByTimeAsync(0);
  beforeEach(() => {
    vi.useFakeTimers();
    locks = []; page = new FakePage();
    awake = new ScreenAwake(async () => { const l = new FakeLock(); locks.push(l); return l; }, page as unknown as Document);
  });
  afterEach(() => { awake.close(); vi.useRealTimers(); });

  it('asks only once a song plays, and once for it', async () => {
    awake.follow(false); page.show(true); await settle();
    expect(locks).toHaveLength(0);
    awake.follow(true); awake.follow(true); await settle();
    expect([locks.length, held()]).toEqual([1, 1]);
  });
  it('holds on for ten minutes after the song stops, from the last stop', async () => {
    awake.follow(true); await settle();
    awake.follow(false); await vi.advanceTimersByTimeAsync(AWAKE_AFTER - 1000);
    awake.follow(true); await vi.advanceTimersByTimeAsync(AWAKE_AFTER * 2);
    expect(held()).toBe(1);
    awake.follow(false); await vi.advanceTimersByTimeAsync(AWAKE_AFTER / 2);
    awake.follow(false); await vi.advanceTimersByTimeAsync(AWAKE_AFTER / 2 - 1);
    expect(held()).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(held()).toBe(0);
    page.show(true); await settle();
    expect(held()).toBe(0);
  });
  it('asks again when the page is back in sight', async () => {
    awake.follow(true); await settle();
    page.show(false); locks[0].end(); await settle();
    expect(locks).toHaveLength(1);
    page.show(true); await settle();
    expect([locks.length, held()]).toEqual([2, 1]);
  });
  it('lets go at the end, also of a lock that comes later', async () => {
    awake.follow(true); awake.close(); await settle();
    expect([locks.length, held()]).toEqual([1, 0]);
    page.show(true); await settle();
    expect(locks).toHaveLength(1);
  });
  it('goes on without, where the browser refuses or cannot', async () => {
    for (const ask of [() => Promise.reject(new Error('NotAllowedError')), async () => undefined]) {
      const refused = new ScreenAwake(ask, page as unknown as Document);
      refused.follow(true); await settle();
      refused.close();
    }
    expect(held()).toBe(0);
  });
});
