// The names of saved files.
import { describe, expect, it } from 'vitest';
import { exportName, plainName } from '../../src/core/fileName';

describe('file names', () => {
  it('keep letters, digits and hyphens', () => {
    expect(plainName('  Neon   harbour! ', 'song')).toBe('neon-harbour');
    expect(plainName('New World Symphony: Largo', 'song')).toBe('new-world-symphony-largo');
    expect(plainName('../a\\b/c:"d"|<e>?*', 'song')).toBe('abcde');
    expect(plainName('Kesäyö №7', 'song')).toBe('kesäyö-7');
  });
  it('fall back when nothing is left', () => expect(plainName(' 🎵?', 'song')).toBe('song'));
  it('say when an export was made, and by what', () => {
    expect(exportName('Rubber ball', 'song', 'mp3', new Date(2026, 0, 2, 3, 4, 5))).toBe('rubber-ball-2026-01-02-030405.nk.mp3');
  });
});
