// Two copies of a list of saved things made into one.
import { expect, it } from 'vitest';
import { mergedLists } from '../../src/core/savedLists';

const merged = (a: unknown, b: unknown) => JSON.parse(mergedLists(JSON.stringify(a), JSON.stringify(b)));

it('keeps everything of both, and of the same name the one saved last', () => {
  const at = (name: string, saved: string, n: number) => ({ name, saved, n });
  expect(merged([at('A', '2026-01-02', 1), at('B', '2026-01-02', 2)], [at('C', '2025-01-01', 3), at('A', '2026-01-01', 4), at('B', '2026-01-03', 5)]).map((x: { n: number }) => x.n)).toEqual([3, 1, 5]);
  // Presets of two types may share a name; things without one are kept unless they are the same
  expect(merged([{ name: 'P', type: 'vcf' }, { x: 1 }], [{ name: 'P', type: 'vco' }, { x: 1 }, null])).toHaveLength(4);
});

it('takes a damaged list as nothing', () => {
  expect([mergedLists('[1]', '{broken'), mergedLists('5', '[2]')]).toEqual(['[1]', '[2]']);
});
