// Following the playhead: into view whenever it moves, and free scrolling while it stands still.
import { describe, expect, it } from 'vitest';
import { PlayheadView } from '../../src/ui/tracks/playheadView';

/** Ten pixels a beat. */
const part = (left: number, width = 500) => ({ width, inset: 100, left }), head = (at: number, playing = false, x: number | null = at * 10, seeks = 0) => ({ at, seeks, x, playing });

describe('PlayheadView', () => {
  it('scrolls when the playhead leaves the view, and when the view is scrolled away from it as the song plays', () => {
    const v = new PlayheadView();
    expect(v.frame(part(0), head(40, true))).toBeUndefined();
    expect(v.frame(part(0), head(40.1, true))).toBe(377);
    expect(v.frame(part(2000), head(42, true))).toBe(396);
    expect(new PlayheadView().frame(part(2000), head(42, true))).toBe(396); // out of view as it begins to play
  });
  it('goes to the playhead however it moves while the song is stopped, and else stays where it is scrolled', () => {
    const v = new PlayheadView();
    expect(v.frame(part(2000), head(42))).toBeUndefined();
    expect(v.frame(part(2000), head(0))).toBe(0);
    expect(v.frame(part(2000), head(0))).toBeUndefined();
    expect(v.frame(part(2000), head(230))).toBeUndefined(); // in view where it went
    expect(v.frame(part(2000), head(230, false, 4600))).toBeUndefined(); // the zoom has changed, not the playhead
  });
  it('goes to the playhead when it is put where it is already', () => {
    const v = new PlayheadView();
    v.frame(part(2000), head(0));
    expect(v.frame(part(2000), head(0, false, 0, 1))).toBe(0);
    expect(v.frame(part(2000), head(0, false, 0, 1))).toBeUndefined();
  });
  it('goes to the playhead after the view was hidden, if it has moved', () => {
    for (const playing of [true, false]) {
      const v = new PlayheadView();
      v.frame(part(0), head(10));
      v.frame(part(0, 0), head(300, playing));
      expect(v.frame(part(0), head(300))).toBe(2976);
    }
    const still = new PlayheadView();
    still.frame(part(2000), head(10));
    still.frame(part(2000, 0), head(10));
    expect(still.frame(part(2000), head(10))).toBeUndefined();
  });
  it('goes to the playhead once when following is switched on, unless it is in view or not here', () => {
    const v = new PlayheadView();
    v.show();
    expect(v.frame(part(2000), head(42))).toBe(396);
    expect(v.frame(part(900), head(42))).toBeUndefined();
    v.show();
    expect(v.frame(part(100), head(42))).toBeUndefined();
    v.show();
    expect(v.frame(part(900), head(42, true, null))).toBeUndefined();
  });
});
