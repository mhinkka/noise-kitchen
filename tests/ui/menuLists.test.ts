// The entries of menus and palettes: which are left when headings are folded.
import { expect, it } from 'vitest';
import { withoutFolded, type MenuEntry } from '../../src/ui/menuLists';

it('leaves out what is under a folded heading, up to the next one', () => {
  const head = (key: string): MenuEntry => ({ kind: 'head', key, label: key }), item = (key: string): MenuEntry => ({ key, label: key, onSelect() {} });
  const all = [item('first'), head('a'), item('a1'), { kind: 'sub' as const, key: 'a2', label: 'a2', items: [] }, head('b'), item('b1'), { ...item('last'), apart: true } as MenuEntry];
  const left = (...folded: string[]) => withoutFolded(all, new Set(folded)).map(e => e.key).join(' ');
  expect(left()).toBe('first a a1 a2 b b1 last');
  expect(left('a')).toBe('first a b b1 last');
  expect(left('a', 'b', 'gone')).toBe('first a b last');
});
