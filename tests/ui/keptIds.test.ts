// The lists of open tracks and folded rows of lines, as read back from the settings.
import { describe, expect, it } from 'vitest';
import { keptIds, MAX_LINE_VIEWS } from '../../src/ui/settings';

describe('keptIds', () => {
  it('keeps strings only, and nothing of what is not a list', () => {
    expect(keptIds(['a', 1, null, 'b\nvol'])).toEqual(['a', 'b\nvol']);
    expect(keptIds('a')).toEqual([]);
    expect(keptIds(undefined)).toEqual([]);
  });
  it('keeps the latest, so that ids of songs no longer open do not pile up', () => {
    const many = Array.from({ length: MAX_LINE_VIEWS + 3 }, (_, i) => `t${i}`);
    expect(keptIds(many)).toEqual(many.slice(3));
  });
});
