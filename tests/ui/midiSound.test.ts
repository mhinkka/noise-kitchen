// Notes from a MIDI keyboard while the browser holds sound back.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MidiSound } from '../../src/ui/midiSound';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

/** A page whose sound starts once it may. */
function page(may: boolean) {
  const p = { may, running: false, told: 0, waiting: [] as (() => void)[], click() { p.may = true; p.waiting.splice(0).forEach(cb => cb()); } };
  const sound = new MidiSound({
    isRunning: () => p.running, start: () => { if (p.may) p.running = true; }, tell: () => { p.told++; },
    onGesture: cb => { p.waiting.push(cb); return () => { p.waiting = []; }; },
  });
  return { p, sound };
}

it('starts the sound without a word where the browser lets it', () => {
  const { p, sound } = page(true);
  sound.note(); vi.runAllTimers();
  expect([p.running, p.told, p.waiting.length]).toEqual([true, 0, 0]);
});

it('tells the user to click, and starts the sound at the first click', () => {
  const { p, sound } = page(false);
  sound.note(); sound.note(); vi.runAllTimers();
  sound.note(); vi.runAllTimers();
  expect([p.running, p.told, p.waiting.length]).toEqual([false, 2, 1]);
  p.click();
  expect(p.running).toBe(true);
  sound.note(); vi.runAllTimers();
  expect(p.told).toBe(2);
});
