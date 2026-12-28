// The keys that go through instruments, on keyboards that type different things with Shift.
import { expect, it } from 'vitest';
import { instrumentStep } from '../../src/ui/tracks/stepKeys';

const press = (key: string, code: string, shiftKey = false, ctrlKey = false) => instrumentStep({ key, code, shiftKey, ctrlKey, metaKey: false, altKey: false });

it('steps with , and . and goes from category to category with Shift, whatever that types', () => {
  expect([press(',', 'Comma'), press('.', 'Period')]).toEqual([{ by: -1, across: false }, { by: 1, across: false }]);
  for (const [less, more] of ['<>', ';:']) expect([press(less, 'Comma', true), press(more, 'Period', true)]).toEqual([{ by: -1, across: true }, { by: 1, across: true }]);
});
it('leaves other keys alone', () => {
  expect([press('.', 'Period', false, true), press(';', 'Semicolon'), press('W', 'Comma', true), press('a', 'KeyA')]).toEqual([undefined, undefined, undefined, undefined]);
});
