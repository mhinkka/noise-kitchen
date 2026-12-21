import { describe, expect, it } from 'vitest';
import { SoftTakeover } from '../../src/core/softTakeover';

describe('soft takeover', () => {
  it('waits until the control has reached the knob, saying which way it is', () => {
    const s = new SoftTakeover();
    expect(s.move('k', 0.1, 0.5, 0)).toBe('up');
    expect(s.move('k', 0.3, 0.5, 10)).toBe('up');
    expect(s.move('k', 0.7, 0.5, 20)).toBe('moves'); // it went past
    expect(s.move('k', 0.9, 0.5, 30)).toBe('moves'); // the knob on screen is behind
    expect(s.move('k', 0.8, 0.9, 5000)).toBe('moves'); // where it was left
  });
  it('waits again once the knob was moved by something else', () => {
    const s = new SoftTakeover();
    expect(s.move('k', 0.5, 0.5, 0)).toBe('moves');
    expect(s.move('k', 0.52, 0.1, 5000)).toBe('down');
  });
  it('follows a knob with steps, which lands beside the control', () => {
    const s = new SoftTakeover();
    expect(s.move('k', 0.3, 0.33, 0, 0.33)).toBe('moves');
    expect(s.move('k', 0.35, 0.33, 5000, 0.33)).toBe('moves');
    expect(s.move('k', 0.6, 0.33, 9000, 0.66)).toBe('moves');
  });
  it('has a control meet each knob anew when it moves more than one', () => {
    const s = new SoftTakeover(), move = (v: number, knob: number, now: number, target: string) => s.move('k', v, knob, now, v, target);
    expect(move(0.2, 0.2, 0, 'a')).toBe('moves');
    expect(move(0.9, 0.5, 100, 'b')).toBe('moves'); // went past b's knob
    expect(move(0.91, 0.2, 200, 'a')).toBe('down'); // where a was left, but the control is elsewhere
  });
  it('keeps knobs apart', () => {
    const s = new SoftTakeover();
    s.move('a', 0.5, 0.5, 0);
    expect(s.move('b', 0.5, 0.9, 1)).toBe('up');
  });
});
