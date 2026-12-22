import { describe, expect, it } from 'vitest';
import { fieldHeight } from '../../../src/ui/ai/askForm';
import { panelWidth } from '../../../src/ui/ai/assistantPanel';
import { ASSISTANT_FIELD, ASSISTANT_WIDTH } from '../../../src/ui/settings';

describe('the height of the field to ask in', () => {
  it('grows as its divider is dragged up, to half of the window', () => {
    expect(fieldHeight(70, -100, 800)).toBe(170);
    expect(fieldHeight(200, 50, 800)).toBe(150);
    expect([fieldHeight(200, -999, 800), fieldHeight(200, 999, 800), fieldHeight(200, 0, 100)]).toEqual([400, ASSISTANT_FIELD.min, ASSISTANT_FIELD.min]);
  });
});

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
