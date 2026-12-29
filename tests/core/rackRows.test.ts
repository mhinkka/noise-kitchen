// The modules that only arrange the rack, and where a NEW ROW strip lands when it is dragged into the empty end of a row.
import { describe, expect, it } from 'vitest';
import { moduleSummary } from '../../src/core/instrumentInfo';
import { sanitize } from '../../src/core/patch';
import { dropStrip, onlyArranges } from '../../src/core/rackRows';
import { readShareHash, shareUrl } from '../../src/core/shareLink';
import { getDef, moduleOrder } from '../../src/modules';

const WIDTHS: Record<string, number> = { a: 100, b: 100, c: 50, d: 80 };
/** Drops the strip `|` at a place among the others, right after a unless given, with some room; `/` is another strip. */
const drop = (order: string, room: number, at = 1) =>
  dropStrip([...order], '|', at, room, id => WIDTHS[id] ?? 0, id => id === '/').join('');

describe('what only arranges the rack', () => {
  it('is NEW ROW and INDENT, and no module with a jack', () => {
    expect(moduleOrder().filter(t => onlyArranges(getDef(t)))).toEqual(['newrow', 'indent', 'note']);
  });
  it('keeps how wide an INDENT is through saving and a share link, and leaves it out of the summary of modules', async () => {
    const p = { modules: [{ id: 'space', type: 'indent' as const, params: { width: 23 } }], cables: [] };
    expect(sanitize(p)!.modules[0].params.width).toBe(23);
    const link = await shareUrl(p, 'Row', 'https://x.test/');
    expect((await readShareHash(new URL(link).hash))!.patch.modules[0].params.width).toBe(23);
    expect(moduleSummary(p)).toEqual([]);
  });
});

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
