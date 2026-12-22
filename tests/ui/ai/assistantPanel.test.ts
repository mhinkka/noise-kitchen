import { describe, expect, it } from 'vitest';
import { panelWidth } from '../../../src/ui/ai/assistantPanel';
import { ASSISTANT_WIDTH } from '../../../src/ui/settings';

describe('the width of the assistant’s panel', () => {
  it('grows as its edge is dragged to the left, within its limits', () => {
    expect(panelWidth(380, -100, 800)).toBe(480);
    expect(panelWidth(380, 50, 800)).toBe(330);
    expect([panelWidth(380, 9999, 800), panelWidth(380, -9999, 800)]).toEqual([ASSISTANT_WIDTH.min, 800]);
  });

  it('starts from what shows when the window is too small for the width kept', () => {
    expect(panelWidth(900, 20, 600)).toBe(580);
    expect(panelWidth(900, 0, 200)).toBe(ASSISTANT_WIDTH.min);
  });
});
