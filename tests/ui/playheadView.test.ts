// Following the playhead: scrolling along, leaving alone a view that was elsewhere, and coming back from the mixer.
import { describe, expect, it } from 'vitest';
import { PlayheadView } from '../../src/ui/tracks/playheadView';

const part = (left: number, width = 500) => ({ width, inset: 100, left });

describe('PlayheadView', () => {
  it('scrolls when the playhead leaves the view, but not when it was out of view to begin with', () => {
    const v = new PlayheadView();
    v.rejoin(true);
    expect(v.frame(part(0), 400, true)).toBeUndefined();
    expect(v.frame(part(0), 401, true)).toBe(377);
    const away = new PlayheadView();
    expect(away.frame(part(2000), 420, true)).toBeUndefined();
    expect(away.frame(part(2000), 430, true)).toBeUndefined();
    away.rejoin(true);
    expect(away.frame(part(2000), 440, true)).toBe(416);
  });
  it('goes to the playhead after the view was hidden, playing or stopped meanwhile', () => {
    for (const playing of [true, false]) {
      const v = new PlayheadView();
      v.rejoin(true);
      v.frame(part(0), 100, true);
      v.frame(part(0, 0), 110, true);
      v.frame(part(0, 0), 3000, playing);
      expect(v.frame(part(0), 3000, playing)).toBe(2976);
      expect(v.frame(part(2976), 3001, true)).toBeUndefined();
      expect(v.frame(part(2976), 3400, true)).toBe(3376);
    }
  });
  it('goes to the playhead when following is switched on, playing or not, unless it is in view', () => {
    const v = new PlayheadView();
    v.frame(part(2000), 420, false);
    v.show();
    expect(v.frame(part(2000), 420, false)).toBe(396);
    expect(v.frame(part(900), 420, false)).toBeUndefined(); // once: scrolling away again is left alone
    v.show();
    expect(v.frame(part(100), 420, false)).toBeUndefined();
  });
  it('stays where it was if the playhead did not move while hidden, or is in view', () => {
    const v = new PlayheadView();
    v.frame(part(2000, 0), 100, false);
    expect(v.frame(part(2000), 100, false)).toBeUndefined();
    v.frame(part(0, 0), 100, true);
    expect(v.frame(part(0), 200, true)).toBeUndefined();
  });
});
