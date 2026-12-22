// The samples offered in SAMPLER: their groups and their order.
import { expect, it } from 'vitest';
import { sampleGroups } from '../../src/core/sampleChoice';

const s = (name: string, category?: string, builtin = false) => ({ id: name, name, builtin, category });

it('are grouped by category, whatever its case, each group by name with numbers in order', () => {
  const all = [s('Drum loop', undefined, true), s('Kick 10', 'drums'), s('Aah', 'Voices'), s('kick 2', 'Drums'), s('Take')];
  expect(sampleGroups(all).map(g => [g.title, ...g.samples.map(x => x.name)])).toEqual([['Drums', 'kick 2', 'Kick 10'], ['Voices', 'Aah'], ['No category', 'Take'], ['Built in', 'Drum loop']]);
  expect(sampleGroups([s('Take')])).toHaveLength(1);
});
