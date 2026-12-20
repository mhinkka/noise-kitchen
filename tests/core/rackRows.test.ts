// Where a NEW ROW strip lands when it is dragged into the empty end of a row.
import { describe, expect, it } from 'vitest';
import { dropStrip } from '../../src/core/rackRows';

const WIDTHS: Record<string, number> = { a: 100, b: 100, c: 50, d: 80 };
/** Drops the strip `|` at a place among the others, right after a unless given, with some room; `/` is another strip. */
const drop = (order: string, room: number, at = 1) =>
  dropStrip([...order], '|', at, room, id => WIDTHS[id] ?? 0, id => id === '/').join('');

describe('a NEW ROW strip dragged into the end of a row', () => {
  it('lets the next modules move up once they fit before it, one by one', () => {
    expect(drop('a|bcd', 99)).toBe('a|bcd');
    expect(drop('a|bcd', 100)).toBe('ab|cd');
    expect(drop('a|bcd', 149)).toBe('ab|cd');
    expect(drop('a|bcd', 150)).toBe('abc|d');
    expect(drop('a|bcd', 1000)).toBe('abcd|');
  });

  it('does not skip a module that does not fit for a narrower one after it', () => {
    expect(drop('a|bcd', 60)).toBe('a|bcd');
  });

  it('goes to the row it is over, from wherever it was', () => {
    expect(drop('abcd|', 0)).toBe('a|bcd');
    expect(drop('a|bcd', 60, 2)).toBe('abc|d');
  });

  it('leaves what comes after another strip on its row, and fills a row it has to itself', () => {
    expect(drop('a|b/cd', 1000)).toBe('ab|/cd');
    expect(drop('a/|bcd', 120, 2)).toBe('a/b|cd');
  });
});
