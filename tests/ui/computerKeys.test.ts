// What the computer keys play, as it is shown beside the drums of the piano roll, and whether there is a keyboard at all.
import { expect, it, vi } from 'vitest';
import { keyLabels, KeysUsers } from '../../src/ui/computerKeys';
import { KeyboardWatch } from '../../src/ui/keyboardThere';

it('names the key of each note, from the note of A up', () => {
  const kit = keyLabels([36]);
  expect([35, 36, 40, 43, 52, 53, 54].map(n => kit.get(n))).toEqual([undefined, 'A', 'D', 'G', ';', "'", undefined]);
  // Two keyboards at once: where both have a note, the lower one's key
  expect([48, 60].map(n => keyLabels([36, 48]).get(n))).toEqual(['K', 'K']);
});

it('knows who plays a track now, and tells of changes', () => {
  const users = new KeysUsers(), heard = vi.fn(), stop = users.subscribe(heard);
  let panel = true;
  const gone = users.add({ base: 36, plays: () => panel });
  users.add({ base: 60, plays: () => !panel, trackId: 'other' });
  expect([users.bases('drums'), users.bases('other')]).toEqual([[36], [36]]);
  panel = false;
  expect([users.bases('drums'), users.bases('other')]).toEqual([[], [60]]);
  gone();
  expect(heard).toHaveBeenCalledTimes(3);
  stop();
  users.add({ base: 1, plays: () => true });
  expect(heard).toHaveBeenCalledTimes(3);
});

it('takes a mouse for a sign of a keyboard, and else waits for a key of a real one', () => {
  expect(new KeyboardWatch(true, new EventTarget()).there()).toBe(true);
  const page = new EventTarget(), watch = new KeyboardWatch(false, page), told = vi.fn();
  watch.subscribe(told);
  const press = (code: string) => page.dispatchEvent(Object.assign(new Event('keydown'), { code }));
  press('');
  expect(watch.there()).toBe(false);
  press('KeyG'); press('KeyA');
  expect(watch.there()).toBe(true);
  expect(told).toHaveBeenCalledTimes(1);
});
