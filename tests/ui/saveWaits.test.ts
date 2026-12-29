import { expect, it } from 'vitest';
import { renameSong } from '../../src/core/songShare';
import { PRESETS } from '../../src/presets';
import { exampleNamed } from '../../src/songs';
import { instrumentWaits } from '../../src/ui/library';
import { songWaits } from '../../src/ui/songLibrary';

it('lets a song be saved once it has a name of its own', () => {
  const song = exampleNamed('Eisenherz')!.make();
  expect(songWaits(song)).toMatch(/is an example song/);
  expect(songWaits({ ...renameSong(song, 'x'), name: ' ' })).toBe('');
  expect(songWaits(renameSong(song, 'My song'))).toBeUndefined();
});

it('lets an instrument be saved once it has a name of its own', () => {
  const { patch } = PRESETS[0], { builtin: _, ...own } = patch;
  expect(instrumentWaits({ ...own, name: '' })).toBe('');
  expect(instrumentWaits({ ...own, name: 'My lead' })).toBeUndefined();
  expect(instrumentWaits({ ...own, name: PRESETS[0].name, builtin: PRESETS[0].name } as typeof patch)).toMatch(/is a built-in instrument/);
});
