import { expect, it } from 'vitest';
import { lagText } from '../../src/ui/audioDetails';

it('says how late the sound is, and since when where the browser does not tell the whole delay', () => {
  expect(lagText({ state: 'running', method: 'speakers', current: 0.0434 })).toBe('Now the sound comes 43 ms late.');
  expect(lagText({ state: 'running', method: 'clocks', current: 0.2 })).toBe('Now the sound comes 200 ms later than when it started.');
  expect(lagText({ state: 'running', method: 'clocks', current: 0 })).toBe('Now the sound is no later than when it started.');
  expect(lagText({ state: 'running', method: null, current: null })).toMatch(/^Measuring/);
  // What was read before a pause no longer holds
  expect(lagText({ state: 'suspended', method: 'speakers', current: 0.04 })).toMatch(/while it is on/);
});
