import { describe, expect, it } from 'vitest';
import { SwitchStepper, SwitchTimeline } from '../../src/audio/switchRouting';

describe('switch timeline', () => {
  it('says which path is open at each moment, changes in the future included', () => {
    const s = new SwitchTimeline(0);
    s.set(1, 2);
    s.set(2, 3);
    expect(s.at(1)).toBe(0);
    expect(s.at(2.5)).toBe(1);
    expect(s.latest).toBe(2);
    expect(s.at(5)).toBe(2);
  });

  it('lets an earlier change replace later ones', () => {
    const s = new SwitchTimeline(0);
    s.set(1, 5);
    s.set(3, 2);
    expect(s.at(10)).toBe(3);
  });
});

describe('sequential switch steps', () => {
  it('start on step 1 at the first clock, then go round the active steps', () => {
    const st = new SwitchStepper();
    expect([1, 2, 3, 4, 5].map(() => st.clock(3, false))).toEqual([0, 1, 2, 0, 1]);
  });

  it('go back to step 1 on reset, and stay there at the next clock', () => {
    const st = new SwitchStepper();
    st.clock(4, false); st.clock(4, false); st.clock(4, false);
    st.reset();
    expect(st.step).toBe(0);
    expect(st.clock(4, false)).toBe(0);
    expect(st.clock(4, false)).toBe(1);
  });

  it('in random mode always move to another active step', () => {
    const st = new SwitchStepper();
    st.clock(4, true);
    let r = 0;
    for (let i = 0; i < 50; i++) {
      const before = st.step, now = st.clock(4, true, () => (r = (r + 0.37) % 1));
      expect(now).not.toBe(before);
      expect(now).toBeGreaterThanOrEqual(0);
      expect(now).toBeLessThan(4);
    }
  });

  it('move on from a step chosen on the panel', () => {
    const st = new SwitchStepper();
    st.jump(2);
    expect(st.clock(4, false)).toBe(3);
  });
});
