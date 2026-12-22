// The samples as SAMPLER's list offers them: in groups by category. The menu of a lane makes the same groups (ui/samples/sampleMenu.ts).
import { sameCategory, sampleShelves } from './categories';
import { sortSamples, type SampleRow } from './sampleList';

/** A sample as it is offered. */
export type SampleChoice = Pick<SampleRow, 'id' | 'name' | 'builtin' | 'category'>;
/** Samples under a heading. */
export interface SampleGroup { title: string; samples: SampleChoice[] }

/** The samples in groups, each by name: the categories, then those in none, and the app's own. Groups without a sample are left out. */
export function sampleGroups(all: readonly SampleChoice[]): SampleGroup[] {
  const { rules, builtin } = sampleShelves, sorted = sortSamples(all, 'name', false, () => 0);
  const own = rules.order(sorted.flatMap(s => (s.builtin ? [] : s.category ?? [])));
  const group = (title: string, test: (s: SampleChoice) => boolean): SampleGroup => ({ title, samples: sorted.filter(test) });
  return [
    ...own.map(c => group(c, s => !s.builtin && !!s.category && sameCategory(s.category, c))),
    group('No category', s => !s.builtin && !s.category),
    group(builtin, s => s.builtin),
  ].filter(g => g.samples.length);
}
