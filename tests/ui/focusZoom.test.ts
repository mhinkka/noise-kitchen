// Safari on an iPhone zooms in on fields unless the viewport says otherwise; only there does the app say so.
import { afterEach, expect, it, vi } from 'vitest';
import { keepScaleOnFocus, withoutFocusZoom } from '../../src/ui/focusZoom';

const PLAIN = 'width=device-width, initial-scale=1';
afterEach(() => vi.unstubAllGlobals());

it('adds a largest scale once', () => {
  expect(withoutFocusZoom(PLAIN)).toBe(`${PLAIN}, maximum-scale=1`);
  expect(withoutFocusZoom(withoutFocusZoom(PLAIN))).toBe(`${PLAIN}, maximum-scale=1`);
});

it('changes the page on an iPhone only', () => {
  const meta = { content: PLAIN };
  vi.stubGlobal('document', { querySelector: () => meta });
  keepScaleOnFocus(false);
  expect(meta.content).toBe(PLAIN);
  keepScaleOnFocus(true);
  expect(meta.content).toContain('maximum-scale=1');
});
