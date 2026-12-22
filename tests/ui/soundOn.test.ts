import { expect, it, vi } from 'vitest';
import { getSettings, setSettings } from '../../src/ui/settings';
import { soundOn } from '../../src/ui/soundOn';

it('ends a pause, for what is pressed in order to hear something, and for the next visit', () => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
  setSettings({ paused: true });
  const setOn = vi.fn();
  soundOn({ setOn });
  expect(setOn).toHaveBeenCalledWith(true);
  expect(getSettings().paused).toBe(false);
});
