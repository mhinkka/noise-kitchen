// The list of all toolbars keeps to what the toolbars and the pins count on.
import { expect, it } from 'vitest';
import { TOOLBARS, TOOLBAR_IDS, type ToolDef } from '../../src/core/toolbars';

it.each(TOOLBAR_IDS)('%s has items with ids, ranks and groups that work', id => {
  const items: readonly ToolDef[] = TOOLBARS[id].items;
  expect(new Set(items.map(x => x.id)).size).toBe(items.length);
  expect(new Set(items.map(x => x.rank)).size).toBe(items.length); // else what leaves first is by chance
  const runs = items.map(x => x.group).filter((g, i, all) => g !== all[i - 1]);
  expect(new Set(runs).size).toBe(runs.length); // a group stands in one place
  const firstEnd = items.findIndex(x => x.end);
  expect(items.slice(firstEnd).every(x => x.end)).toBe(true);
});
