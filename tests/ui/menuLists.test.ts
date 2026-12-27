// The entries of menus and palettes: which are left when headings are folded.
import { expect, it } from 'vitest';
import { countsUnder, withoutFolded, type MenuEntry } from '../../src/ui/menuLists';

it('leaves out what is under a folded heading, up to the next one', () => {
  const head = (key: string): MenuEntry => ({ kind: 'head', key, label: key }), item = (key: string): MenuEntry => ({ key, label: key, onSelect() {} });
  const all = [item('first'), head('a'), item('a1'), { kind: 'sub' as const, key: 'a2', label: 'a2', items: [] }, head('b'), item('b1'), { ...item('last'), apart: true } as MenuEntry];
  const left = (...open: string[]) => withoutFolded(all, new Set(open)).map(e => e.key).join(' ');
  expect(left('a', 'b')).toBe('first a a1 a2 b b1 last');
  expect(left('b')).toBe('first a b b1 last');
  expect(left('gone')).toBe('first a b last');
  const open = [{ ...head('c'), startsOpen: true } as MenuEntry, item('c1')];
  expect([withoutFolded(open, new Set()).length, withoutFolded(open, new Set(['c'])).length]).toEqual([2, 1]);
});

it('counts what can be chosen under each heading, also within its categories', () => {
  const head = (key: string): MenuEntry => ({ kind: 'head', key, label: key }), item = (key: string): MenuEntry => ({ key, label: key, onSelect() {} });
  const all = [item('first'), head('a'), item('a1'), { kind: 'sub' as const, key: 'a2', label: 'a2', items: [head('x'), item('x1'), item('x2')] }, head('b'), head('c'), item('c1'), { ...item('last'), apart: true } as MenuEntry];
  expect([...countsUnder(all)]).toEqual([['a', 3], ['b', 0], ['c', 1]]);
});
