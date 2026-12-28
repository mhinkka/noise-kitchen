// The toolbar of the full screen hides while the user is idle: what counts as doing something, and what as being idle.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IDLE_AFTER, IdleWatch } from '../../src/ui/present/idleWatch';

describe('IdleWatch', () => {
  let page: EventTarget, idle: boolean, watch: IdleWatch, x: number;
  const deed = (type: string, o: object = {}) => page.dispatchEvent(Object.assign(new Event(type), { pointerType: 'mouse', screenX: ++x, screenY: 0, ...o }));
  const pass = (ms = IDLE_AFTER) => vi.advanceTimersByTime(ms);
  beforeEach(() => {
    vi.useFakeTimers();
    page = new EventTarget(); idle = false; x = 0;
    watch = new IdleWatch(i => { idle = i; }, e => !!(e as Event & { bar?: boolean }).bar, page);
  });
  afterEach(() => { watch.close(); vi.useRealTimers(); });

  it('is idle after a moment, and at once not when something is done', () => {
    pass(IDLE_AFTER - 1); expect(idle).toBe(false);
    pass(1); expect(idle).toBe(true);
    for (const type of ['pointermove', 'pointerdown', 'pointerup', 'wheel', 'keydown']) {
      deed(type); expect(idle, type).toBe(false);
      deed('pointerup'); pass(); expect(idle, type).toBe(true);
    }
  });
  it('takes a move to the same place for none', () => {
    deed('pointermove', { screenX: 5 }); pass();
    deed('pointermove', { screenX: 5 }); expect(idle).toBe(true);
  });
  it('is never idle with the mouse on the toolbar, or while something is held', () => {
    deed('pointermove', { bar: true }); pass(IDLE_AFTER * 5); expect(idle).toBe(false);
    deed('pointermove'); pass(); expect(idle).toBe(true);
    deed('pointerdown'); pass(IDLE_AFTER * 5); expect(idle).toBe(false);
    deed('pointerup'); pass(); expect(idle).toBe(true);
  });
  it('is idle after a tap on the toolbar', () => {
    deed('pointerdown', { pointerType: 'touch', bar: true }); deed('pointerup', { pointerType: 'touch', bar: true });
    pass(); expect(idle).toBe(true);
  });
  it('tells nothing once closed', () => { watch.close(); pass(); expect(idle).toBe(false); });
});
