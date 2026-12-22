// What the views leave for the page after a reload.
import { expect, it } from 'vitest';
import { ViewMemory } from '../../src/ui/viewMemory';

it('gives back once what was left, and leaves on what nobody took', () => {
  let text: string | null = null;
  const storage = { getItem: () => text, setItem: (_: string, v: string) => { text = v; } };
  const a = new ViewMemory(() => storage);
  a.watch('track', () => 't2');
  a.watch('gone', () => 1)();
  a.watch('notes', () => 'c1');
  a.leave();
  const b = new ViewMemory(() => storage);
  expect([b.take('track'), b.take('track'), b.take('gone')]).toEqual(['t2', undefined, undefined]);
  b.leave();
  expect(new ViewMemory(() => storage).take('notes')).toBe('c1');
  text = '{broken';
  expect(new ViewMemory(() => storage).take('notes')).toBeUndefined();
  expect(new ViewMemory(() => { throw new Error('no storage'); }).take('x')).toBeUndefined();
});
