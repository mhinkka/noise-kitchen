// Copying, pasting, duplicating and removing come first in every context menu.
import { describe, expect, it } from 'vitest';
import { editsFirst } from '../../src/ui/menuOrder';
import type { ModMenuItem } from '../../src/ui/moduleMenu';

/** Entries from their names, with | for a line above the next. */
const items = (text: string): ModMenuItem[] => text.split(' ').map(a => ({ act: a.replace('|', ''), label: a, sep: a.startsWith('|') }));
const shown = (list: readonly ModMenuItem[]) => list.map(i => (i.sep ? '|' : '') + i.act).join(' ');
const order = (text: string) => { const { edits, rest } = editsFirst(items(text)); return [shown(edits), shown(rest)]; };

describe('the order of a context menu', () => {
  it('puts the common entries first, in the same order everywhere', () => {
    expect(order('edit |split |remove dup copy |paste cut')).toEqual(['copy cut paste dup remove', 'edit |split']);
    expect(order('rename |dupc dup |pastec paste |delete remove')).toEqual(['paste pastec dup dupc remove delete', 'rename']);
    expect(order('all |edit |remove copy')).toEqual(['copy remove all', '|edit']);
  });
  it('keeps the lines between the groups that are left', () => {
    expect(order('a |copy b |cut |c d')[1]).toBe('a |b |c d');
    expect(order('|start copy paste |remove')).toEqual(['copy paste remove', '|start']);
  });
  it('leaves a menu without them as it is', () => {
    expect(order('a |b c')).toEqual(['', 'a |b c']);
  });
});
